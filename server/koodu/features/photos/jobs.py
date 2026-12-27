"""What happens when Undo ends, and the nightly removal of old picture files."""

from __future__ import annotations

from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from koodu import clock, config, events, notify_queue, plant, policy, stream, tulsi
from koodu.db import Conn
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")
# Wrapped is kept 7 days; after this a week's pictures go even if its row is already gone.
WRAPPED_GONE = timedelta(days=8)
OPEN_FOR = timedelta(minutes=2)


# --- Undo is over --------------------------------------------------------------------


def plan_release(db: Conn, now: datetime):
    rows = db.execute(
        "SELECT p.id, p.release_at FROM photo p JOIN app_user u ON u.id = p.owner_id"
        " WHERE u.world_id IS ? AND p.release_at <= ?"
        " AND NOT EXISTS (SELECT 1 FROM job j WHERE j.key = 'photo:' || p.id)",
        (db.world_id, clock.iso(now)),
    )
    return [
        (f"photo:{row['id']}", clock.parse(row["release_at"]), {"photo_id": row["id"]})
        for row in rows
    ]


def run_release(db: Conn, payload: dict) -> None:
    """The photo now exists for others: events, the plant, the snap push and the hint."""
    photo_id = payload["photo_id"]
    with db.tx():
        photo = db.execute(
            "SELECT p.owner_id, p.kind, u.name, u.handle FROM photo p"
            " JOIN app_user u ON u.id = p.owner_id WHERE p.id = ?",
            (photo_id,),
        ).fetchone()
        if photo is None:  # undone
            return
        owner = photo["owner_id"]
        groups = db.execute(
            "SELECT g.id, g.name FROM photo_group pg JOIN grp g ON g.id = pg.group_id"
            " WHERE pg.photo_id = ?",
            (photo_id,),
        ).fetchall()
        for group in groups:
            events.record(db, group["id"], "photo", owner, photo_id)
            tulsi.add(db, group["id"], owner, photo["kind"])
            plant.add(db, group["id"], owner, "photo")
        hidden = policy.hidden(db, owner)
        viewers = {
            row["viewer_id"]
            for row in db.execute(
                "SELECT viewer_id FROM photo_view WHERE photo_id = ?", (photo_id,)
            )
        } - hidden
        if photo["kind"] == "instant":
            stream.hint(viewers, "pile")  # silent: the count changes and nothing else
            return
        for group in groups:
            stream.hint(viewers | {owner}, "snaps", group["id"])
            notify_queue.push(
                db,
                "snap",
                viewers,
                group_id=group["id"],
                vars={"name": photo["name"] or photo["handle"], "group": group["name"]},
                dedupe=f"snap:{photo_id}",
            )


# --- old files -----------------------------------------------------------------------


def _week_end(released: datetime, tz: str) -> datetime:
    """The Saturday 20:00, group time, whose wrapped can use a photo released then."""
    local = released.astimezone(ZoneInfo(tz))
    saturday = local.date() + timedelta(days=(5 - local.weekday()) % 7)
    end = datetime.combine(saturday, time(20), local.tzinfo)
    return end if end >= local else end + timedelta(days=7)


def _wrapped_is_done(db: Conn, group, released: datetime, now: datetime) -> bool:
    end = _week_end(released, group["tz"])
    if now >= end + WRAPPED_GONE:
        return True
    return (
        db.execute(
            "SELECT 1 FROM wrapped WHERE group_id = ? AND built_at >= ?",
            (group["id"], clock.iso(end)),
        ).fetchone()
        is not None
    )


def plan_clean(db: Conn, now: datetime):
    if db.world_id is not None:  # one pass covers every world
        return []
    local = now.astimezone(ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:photos:{local.date()}", due, {})]


def run_clean(db: Conn, payload: dict) -> None:
    """Expired pictures go once their week's wrapped exists and does not hold them."""
    gone: list[str] = []
    with db.tx():
        photos = db.execute(
            "SELECT p.id, p.file, p.release_at, p.expires_at, u.world_id FROM photo p"
            " JOIN app_user u ON u.id = p.owner_id"
            " WHERE p.file IS NOT NULL AND p.expires_at IS NOT NULL"
        ).fetchall()
        for photo in photos:
            now = clock.now(photo["world_id"])
            if clock.parse(photo["expires_at"]) + OPEN_FOR > now:
                continue
            groups = db.execute(
                "SELECT g.id, g.tz FROM photo_group pg JOIN grp g ON g.id = pg.group_id"
                " WHERE pg.photo_id = ?",
                (photo["id"],),
            ).fetchall()
            released = clock.parse(photo["release_at"])
            if not all(_wrapped_is_done(db, group, released, now) for group in groups):
                continue
            used = db.execute(
                "SELECT 1 FROM wrapped WHERE instr(slides_json, ?) > 0", (photo["id"],)
            ).fetchone()
            if used:
                continue
            db.execute("UPDATE photo SET file = NULL WHERE id = ?", (photo["id"],))
            gone.append(photo["file"])
            said = db.execute(
                "SELECT file FROM photo_voice WHERE photo_id = ?", (photo["id"],)
            ).fetchone()
            if said:  # what was said goes with the picture
                db.execute("DELETE FROM photo_voice WHERE photo_id = ?", (photo["id"],))
                gone.append(said["file"])
    for file in gone:
        (config.settings().data / file).unlink(missing_ok=True)


jobs = [
    Job("photo_release", plan_release, run_release),
    Job("clean_photos", plan_clean, run_clean),
]

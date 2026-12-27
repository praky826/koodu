"""Building a week's wrapped, and forgetting it after 7 days.

`slides_json` holds ids, counts and titles only. Names and captions are read when it is
shown, so a photo or account that is gone leaves nothing to show.
"""

from __future__ import annotations

import json
from collections import Counter
from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from koodu import ai, clock, i18n, notify_queue, plant, policy, stream
from koodu.db import Conn
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")
WEEK = timedelta(days=7)
KEPT = timedelta(days=7)
EIGHT_PM = time(20)


def _last_saturday(now: datetime, tz: str) -> datetime:
    """The latest Saturday 20:00, group time, that is not in the future."""
    local = now.astimezone(ZoneInfo(tz))
    saturday = local.date() - timedelta(days=(local.weekday() - 5) % 7)
    end = datetime.combine(saturday, EIGHT_PM, local.tzinfo)
    return end if end <= local else end - WEEK


# --- what goes in --------------------------------------------------------------------


def _photos(db: Conn, group_id: str, start: str, end: str) -> list[dict]:
    """This week's photos of this group's members that may come back, oldest first, with
    the laughs and hearts this group's other members gave them."""
    members = policy.active_members(db, group_id)
    photos = [
        dict(row) | {"laughs": 0, "hearts": 0}
        for row in db.execute(
            "SELECT p.id, p.owner_id, p.caption FROM photo p"
            " JOIN photo_group pg ON pg.photo_id = p.id"
            " WHERE pg.group_id = ? AND p.no_reuse = 0 AND p.file IS NOT NULL"
            " AND p.release_at > ? AND p.release_at <= ?"
            " ORDER BY p.created_at, p.rowid",
            (group_id, start, end),
        )
        if row["owner_id"] in members
    ]
    for photo in photos:
        for row in db.execute(
            "SELECT user_id, laugh, heart FROM reaction WHERE photo_id = ?", (photo["id"],)
        ):
            if row["user_id"] in members and row["user_id"] != photo["owner_id"]:
                photo["laughs"] += row["laugh"]
                photo["hearts"] += row["heart"]
    return photos


def _award(type: str, photos: list[dict], count: str) -> list[dict]:
    """The photo with the most; a tie goes to the earliest. None without reactions."""
    best = max(photos, key=lambda p: p[count], default=None)
    if best is None or not best[count]:
        return []
    return [
        {"type": type, "photo_id": best["id"], "owner_id": best["owner_id"], count: best[count]}
    ]


def _best_moments(photos: list[dict]) -> list[dict]:
    """Each contributor's best photo, contributors in the order they first shared."""
    mine: dict[str, list[dict]] = {}
    for photo in photos:
        mine.setdefault(photo["owner_id"], []).append(photo)
    return [max(own, key=lambda p: p["laughs"] + p["hearts"]) for own in mine.values()]


async def _titles(moments: list[dict], lang: str, world_id: str | None) -> list[dict]:
    """{"title": ...} written from the caption, else {"title_key": ...} from the fixed
    list, which is put into each reader's own language when shown."""
    keys = [key for key in i18n.english() if key.startswith("wrapped_title.")]
    fixed = {i18n.text(code, key) for code in (lang, "en") for key in keys}
    out = [{"title_key": keys[n % len(keys)]} for n in range(len(moments))]
    captioned = [n for n, photo in enumerate(moments) if photo["caption"]]
    if captioned:
        captions = [moments[n]["caption"] for n in captioned]
        result = await ai.titles(captions, lang, ai.Ctx("text", None, world_id))
        for n, title in zip(captioned, result.value, strict=False):
            if title not in fixed:
                out[n] = {"title": title}
    return out


def _plant(db: Conn, group_id: str, start: str, end: str) -> dict:
    """The stage at both ends of the week, counted back from today's: every step up
    left a `stage` event, and every step down of a tulsi a `stage_down` one."""

    def steps(after: str, upto: str) -> int:
        return db.execute(
            "SELECT COALESCE(SUM(CASE kind WHEN 'stage' THEN 1 ELSE -1 END), 0) AS n"
            " FROM event WHERE group_id = ? AND kind IN ('stage', 'stage_down')"
            " AND created_at > ? AND created_at <= ?",
            (group_id, after, upto),
        ).fetchone()["n"]

    plant.settle(db, group_id)
    stage = plant.stage(db, group_id)
    to_stage = max(stage - steps(end, "9999"), 0)
    return {
        "type": "plant",
        "from_stage": max(to_stage - steps(start, end), 0),
        "to_stage": to_stage,
    }


# --- building ------------------------------------------------------------------------


def _built(db: Conn, group_id: str, week_start: str) -> bool:
    return (
        db.execute(
            "SELECT 1 FROM wrapped WHERE group_id = ? AND week_start = ?", (group_id, week_start)
        ).fetchone()
        is not None
    )


def plan_build(db: Conn, now: datetime):
    planned = []
    for group in db.execute(
        "SELECT id, tz, created_at FROM grp WHERE world_id IS ?", (db.world_id,)
    ).fetchall():
        end = _last_saturday(now, group["tz"])
        # However late, the latest week is built. Never one from before the group.
        if clock.parse(group["created_at"]) >= end:
            continue
        if _built(db, group["id"], (end.date() - WEEK).isoformat()):
            continue
        saturday = end.date().isoformat()
        payload = {"group_id": group["id"], "saturday": saturday}
        planned.append((f"wrap:{group['id']}:{saturday}", end, payload))
    return planned


def _viewers(db: Conn, group_id: str, end: str) -> set[str]:
    """Who was in the group that week and still is."""
    rows = db.execute(
        "SELECT user_id FROM member WHERE group_id = ? AND joined_at <= ?", (group_id, end)
    )
    return {row["user_id"] for row in rows} & policy.active_members(db, group_id)


async def run_build(db: Conn, payload: dict) -> None:
    group_id = payload["group_id"]
    group = db.execute("SELECT * FROM grp WHERE id = ?", (group_id,)).fetchone()
    if group is None:
        return
    saturday = date.fromisoformat(payload["saturday"])
    closes = datetime.combine(saturday, EIGHT_PM, ZoneInfo(group["tz"]))
    start, end = clock.iso(closes - WEEK), clock.iso(closes)
    week_start = (saturday - WEEK).isoformat()
    if _built(db, group_id, week_start):
        return

    moments = _best_moments(_photos(db, group_id, start, end))
    langs = Counter(
        row["lang"]
        for user_id in sorted(_viewers(db, group_id, end))
        for row in db.execute("SELECT lang FROM app_user WHERE id = ?", (user_id,))
    )
    lang = langs.most_common(1)[0][0] if langs else "en"
    # No transaction is open while the titles are written.
    titles = await _titles(moments, lang, group["world_id"])
    title_of = {photo["id"]: title for photo, title in zip(moments, titles, strict=True)}

    with db.tx():
        if _built(db, group_id, week_start):
            return
        viewers = _viewers(db, group_id, end)
        if not viewers:
            return
        photos = _photos(db, group_id, start, end)
        people = [
            {
                "type": "person",
                "photo_id": photo["id"],
                "owner_id": photo["owner_id"],
                "laughs": photo["laughs"],
                "hearts": photo["hearts"],
                **title_of[photo["id"]],
            }
            for photo in _best_moments(photos)
            if photo["id"] in title_of
        ]
        laughs = _award("laughs", photos, "laughs")
        others = [p for p in photos if not laughs or p["id"] != laughs[0]["photo_id"]]
        summary = {
            "type": "summary",
            "rows": [
                {k: v for k, v in slide.items() if k not in ("type", "laughs", "hearts")}
                for slide in people
            ],
        }
        slides = [
            {"type": "intro"},
            *laughs,
            *_award("loved", others, "hearts"),
            *people,
            _plant(db, group_id, start, end),
            summary,
        ]
        db.execute(
            "INSERT INTO wrapped(group_id, week_start, slides_json, built_at) VALUES (?, ?, ?, ?)",
            (group_id, week_start, json.dumps(slides), clock.iso(clock.now(group["world_id"]))),
        )
        db.executemany(
            "INSERT OR IGNORE INTO wrapped_viewer(group_id, week_start, user_id) VALUES (?, ?, ?)",
            [(group_id, week_start, user_id) for user_id in viewers],
        )
        stream.hint(viewers, "wrapped", group_id)
        if people:  # a week without photos is quiet
            notify_queue.push(
                db,
                "wrapped",
                viewers,
                group_id,
                vars={"group": group["name"]},
                dedupe=f"wrapped:{group_id}:{week_start}",
            )


# --- after 7 days --------------------------------------------------------------------


def plan_clean(db: Conn, now: datetime):
    if db.world_id is not None:  # one pass covers every world
        return []
    local = now.astimezone(ZONE)
    # Before the photos clean-up at 03:00, which then removes the pictures let go here.
    due = local.replace(hour=2, minute=50, second=0, microsecond=0)
    return [(f"clean:wrapped:{local.date()}", due, {})]


def run_clean(db: Conn, payload: dict) -> None:
    """Narration audio is in ai_cache, which the foundation empties after 7 days."""
    with db.tx():
        rows = db.execute(
            "SELECT w.group_id, w.week_start, w.built_at, g.world_id FROM wrapped w"
            " JOIN grp g ON g.id = w.group_id"
        ).fetchall()
        for row in rows:
            if row["built_at"] > clock.iso(clock.now(row["world_id"]) - KEPT):
                continue
            week = (row["group_id"], row["week_start"])
            db.execute("DELETE FROM wrapped_viewer WHERE group_id = ? AND week_start = ?", week)
            db.execute("DELETE FROM wrapped WHERE group_id = ? AND week_start = ?", week)


jobs = [
    Job("wrapped_build", plan_build, run_build),
    Job("clean_wrapped", plan_clean, run_clean),
]

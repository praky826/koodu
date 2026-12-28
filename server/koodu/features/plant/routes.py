from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from koodu import clock, db, events, notify_queue, plant, policy, species, stream, tulsi
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")

router = APIRouter()


@router.get("/groups/{g}/plant")
def get_plant(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        return plant.look(conn, g, user.id)


@router.get("/groups/{g}/plant/week")
def get_week(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        return plant.week(conn, g, group["world_id"], group["tz"])


def _may_choose(conn, group, user_id: str) -> bool:
    """Whoever made the courtyard. If they have left, anyone in it."""
    maker = group["creator_id"]
    return maker == user_id or maker not in policy.active_members(conn, group["id"])


@router.get("/groups/{g}/plant/choice")
def get_choice(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        return species.of(conn, g) | {
            "recommended": species.RECOMMENDED.get(group["type"], species.DEFAULT),
            "type": group["type"],
            "may_choose": _may_choose(conn, group, user.id),
        }


class Choice(BaseModel):
    species: str


@router.put("/groups/{g}/plant/choice")
def put_choice(g: str, body: Choice, user: User = Depends(current_user)):
    """Another plant, with every stage, pot and milestone kept."""
    if body.species not in species.SPECIES:
        raise ApiError(400)
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        if not _may_choose(conn, group, user.id):
            raise ApiError(403)
        first = not species.of(conn, g)["chosen"]
        now = clock.now(group["world_id"])
        changed = species.choose(conn, g, body.species, user.id, now)
        everyone = policy.active_members(conn, g)
        if changed and (not first or len(everyone) > 1):
            events.record(conn, g, "plant")
            notify_queue.push(
                conn,
                "plant",
                everyone - {user.id},
                g,
                vars={"group": group["name"]},
                dedupe=f"plant:{g}:{body.species}:{now.date()}",
            )
        stream.hint(everyone, "plant", g)
        return species.of(conn, g)


@router.get("/tulsi")
def get_tulsi(user: User = Depends(current_user)):
    """Every group's tulsi, in the order of /groups. `mine` is the caller's own marks for
    today and nothing about anyone else. Reading changes nothing."""
    with db.read() as conn:
        hidden = policy.hidden(conn, user.id)
        groups = conn.execute(
            "SELECT g.* FROM grp g JOIN member m ON m.group_id = g.id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (user.id,),
        ).fetchall()
        out = []
        for group in groups:
            today = clock.local_date(group["world_id"], group["tz"])
            midnight = datetime.combine(today, time(), ZoneInfo(group["tz"]))
            photo = conn.execute(
                "SELECT 1 FROM photo p JOIN photo_group pg ON pg.photo_id = p.id"
                " WHERE p.owner_id = ? AND pg.group_id = ? AND p.created_at >= ?"
                " UNION SELECT 1 FROM moment m JOIN moment_group mg ON mg.moment_id = m.id"
                " WHERE m.owner_id = ? AND mg.group_id = ? AND m.created_at >= ?",
                (user.id, group["id"], clock.iso(midnight)) * 2,
            ).fetchone()
            task = conn.execute(
                "SELECT 1 FROM task_done WHERE group_id = ? AND local_date = ? AND user_id = ?"
                " UNION SELECT 1 FROM quest q JOIN quest_part p ON p.quest_id = q.id"
                " WHERE q.group_id = ? AND q.local_date = ? AND p.user_id = ? AND p.state = 'done'",
                (group["id"], today.isoformat(), user.id) * 2,
            ).fetchone()
            # How many tasks have been finished here today, by anyone. Never by whom.
            done = conn.execute(
                "SELECT (SELECT COUNT(*) FROM task_done WHERE group_id = ? AND local_date = ?)"
                " + (SELECT COUNT(*) FROM quest q JOIN quest_part p ON p.quest_id = q.id"
                " WHERE q.group_id = ? AND q.local_date = ? AND p.state = 'done') AS n",
                (group["id"], today.isoformat()) * 2,
            ).fetchone()["n"]
            out.append(
                {
                    "group_id": group["id"],
                    "name": group["name"],
                    "type": group["type"],
                    **tulsi.state(conn, group["id"]),
                    "mine": {"photo": photo is not None, "task": task is not None},
                    "done": done,
                    "count": len(policy.active_members(conn, group["id"]) - hidden),
                }
            )
    return out


def plan(db, now):
    local = now.astimezone(ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:plant:{db.world_id or ''}:{local.date()}", due, {})]


def run(db, payload):
    """Delete shares of days that have passed, each in its group's own timezone."""
    tulsi.forget_day(db)
    with db.tx():
        groups = db.execute(
            "SELECT id, tz FROM grp WHERE world_id IS ?"
            " AND id IN (SELECT group_id FROM plant_share)",
            (db.world_id,),
        ).fetchall()
        for group in groups:
            db.execute(
                "DELETE FROM plant_share WHERE group_id = ? AND local_date < ?",
                (group["id"], clock.local_date(db.world_id, group["tz"]).isoformat()),
            )


jobs = [Job("clean_plant", plan, run)]

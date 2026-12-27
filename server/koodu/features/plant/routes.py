from __future__ import annotations

from datetime import datetime, time
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from koodu import clock, db, plant, policy, tulsi
from koodu.auth import User, current_user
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
            out.append(
                {
                    "group_id": group["id"],
                    "name": group["name"],
                    "type": group["type"],
                    **tulsi.state(conn, group["id"]),
                    "mine": {"photo": photo is not None, "task": task is not None},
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

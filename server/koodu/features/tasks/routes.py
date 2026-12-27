"""Only you see what you did: `done` is the caller's own, and the event has no actor."""

from __future__ import annotations

from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from koodu import clock, db, events, plant, policy, tulsi
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.features.tasks import daily
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")

router = APIRouter()


@router.get("/groups/{g}/tasks")
def get_tasks(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        today = clock.local_date(group["world_id"], group["tz"])
        tasks = daily.todays(conn, group, today)
        done = {
            row["slot"]
            for row in conn.execute(
                "SELECT slot FROM task_done WHERE group_id = ? AND local_date = ? AND user_id = ?",
                (g, today.isoformat(), user.id),
            )
        }
    return [{**task, "done": task["slot"] in done} for task in tasks]


@router.post("/groups/{g}/tasks/{slot}/done")
def finish(g: str, slot: int, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        today = clock.local_date(group["world_id"], group["tz"])
        if slot not in {task["slot"] for task in daily.todays(conn, group, today)}:
            raise ApiError(404)
        first = conn.execute(
            "INSERT OR IGNORE INTO task_done(group_id, local_date, slot, user_id)"
            " VALUES (?, ?, ?, ?)",
            (g, today.isoformat(), slot, user.id),
        ).rowcount
        if first:
            events.record(conn, g, "task")
            tulsi.add(conn, g, user.id, "task")
            plant.add(conn, g, user.id, "task")
        return plant.view(conn, g, user.id)


def plan(db, now):
    local = now.astimezone(ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:tasks:{db.world_id or ''}:{local.date()}", due, {})]


def run(db, payload):
    """Delete who did what once the day has passed in the group's own timezone."""
    with db.tx():
        groups = db.execute(
            "SELECT id, tz FROM grp WHERE world_id IS ? AND id IN (SELECT group_id FROM task_done)",
            (db.world_id,),
        ).fetchall()
        for group in groups:
            db.execute(
                "DELETE FROM task_done WHERE group_id = ? AND local_date < ?",
                (group["id"], clock.local_date(db.world_id, group["tz"]).isoformat()),
            )


jobs = [Job("clean_tasks", plan, run)]

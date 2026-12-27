from __future__ import annotations

from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends

from koodu import clock, db, plant, policy, stream
from koodu.auth import User, current_user
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")

router = APIRouter()


@router.get("/groups/{g}/plant")
def get_plant(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        return plant.look(conn, g, user.id)


def plan(db, now):
    local = now.astimezone(ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:plant:{db.world_id or ''}:{local.date()}", due, {})]


def run(db, payload):
    """Judge each family's days that have passed, then delete the shares of those days, each
    in its group's own timezone."""
    with db.tx():
        for group in db.execute(
            "SELECT id FROM grp WHERE world_id IS ? AND type = 'family'"
            " AND id IN (SELECT group_id FROM plant)",
            (db.world_id,),
        ).fetchall():
            plant.settle(db, group["id"])
            stream.hint(policy.active_members(db, group["id"]), "plant", group["id"])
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

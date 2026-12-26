"""Who is in each open call, when it counts for the plant, and when it ends.

A call is one `live_call` row and a `live_presence` row per account in it. All of them
go when the last person does. What stays is that the group had a call that day, never
who was in it. Times are those of the group's world.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from koodu import clock, events, plant, policy, stream
from koodu.db import Conn
from koodu.scheduler import Job

GONE_AFTER = timedelta(seconds=25)
TOGETHER = timedelta(seconds=30)


def is_open(db: Conn, group_id: str) -> bool:
    return (
        db.execute("SELECT 1 FROM live_call WHERE group_id = ?", (group_id,)).fetchone() is not None
    )


def there(db: Conn, group_id: str) -> list:
    """Active members in the call, in the order they came."""
    return db.execute(
        "SELECT p.user_id, p.first_at, p.beat_at, u.name, u.handle FROM live_presence p"
        " JOIN app_user u ON u.id = p.user_id"
        " JOIN member m ON m.group_id = p.group_id AND m.user_id = p.user_id"
        " WHERE p.group_id = ? AND m.left_at IS NULL AND m.removed = 0"
        " ORDER BY p.first_at, p.user_id",
        (group_id,),
    ).fetchall()


def names(db: Conn, group_id: str, viewer_id: str) -> list[str]:
    """What this viewer is shown: nobody blocked either way."""
    hidden = policy.hidden(db, viewer_id)
    return [r["name"] or r["handle"] for r in there(db, group_id) if r["user_id"] not in hidden]


def arrive(db: Conn, group, user_id: str) -> None:
    """Join, or a beat. One row an account, however many devices it has."""
    now = clock.iso(clock.now(group["world_id"]))
    db.execute(
        "INSERT INTO live_presence(group_id, user_id, first_at, beat_at) VALUES (?, ?, ?, ?)"
        " ON CONFLICT(group_id, user_id) DO UPDATE SET beat_at = excluded.beat_at",
        (group["id"], user_id, now, now),
    )


def count(db: Conn, group) -> None:
    """Two accounts in it together for 30 seconds count for the plant, once a day."""
    today = clock.local_date(group["world_id"], group["tz"]).isoformat()
    done = db.execute(
        "SELECT 1 FROM event WHERE group_id = ? AND kind = 'call' AND local_date = ?",
        (group["id"], today),
    ).fetchone()
    if done:
        return
    stays = [
        (clock.parse(r["first_at"]), clock.parse(r["beat_at"])) for r in there(db, group["id"])
    ]
    # Together is from when the later one came to the last beat both have reached.
    if any(
        min(a[1], b[1]) - max(a[0], b[0]) >= TOGETHER
        for i, a in enumerate(stays)
        for b in stays[i + 1 :]
    ):
        events.record(db, group["id"], "call")
        plant.add(db, group["id"], None, "call")


def settle(db: Conn, group) -> None:
    """Drop those who stopped beating, and end a call that nobody is left in."""
    limit = clock.iso(clock.now(group["world_id"]) - GONE_AFTER)
    db.execute("DELETE FROM live_presence WHERE group_id = ? AND beat_at < ?", (group["id"], limit))
    if not is_open(db, group["id"]) or there(db, group["id"]):
        return
    db.execute("DELETE FROM live_presence WHERE group_id = ?", (group["id"],))
    db.execute("DELETE FROM live_call WHERE group_id = ?", (group["id"],))
    stream.hint(policy.active_members(db, group["id"]), "call_end", group["id"])


def plan(db: Conn, now: datetime):
    """Runs on every tick. It does the work here and plans no job, because a job row
    would stay behind as a record of when each call ran."""
    groups = db.execute(
        "SELECT g.id, g.world_id, g.tz FROM live_call c JOIN grp g ON g.id = c.group_id"
        " WHERE g.world_id IS ?",
        (db.world_id,),
    ).fetchall()
    if groups:
        with db.tx():
            for group in groups:
                settle(db, group)
                count(db, group)
    return []


def run(db: Conn, payload: dict) -> None:
    """Never called: `plan` returns nothing."""


jobs = [Job("calls_presence", plan, run)]

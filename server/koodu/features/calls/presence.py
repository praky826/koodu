"""Who is in each open call, when it counts for the plant, and when it ends.

A call is one `live_call` row and a `live_presence` row per account in it. All of them
go when the last person does. What stays is that the group had a call that day, never
who was in it. Times are those of the group's world.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta

from koodu import clock, events, plant, policy, stream, tulsi
from koodu.db import Conn
from koodu.features.calls import pair
from koodu.ids import new_id
from koodu.scheduler import Job

GONE_AFTER = timedelta(seconds=25)
TOGETHER = timedelta(seconds=30)


@dataclass(frozen=True)
class Line:
    """Where one call is kept: its two tables and the columns that name it.

    The table and column names are fixed here and never come from a request.
    """

    calls: str
    presence: str
    columns: tuple[str, ...]
    key: tuple[str, ...]

    @property
    def where(self) -> str:
        return " AND ".join(f"{column} = ?" for column in self.columns)


def of_group(group_id: str) -> Line:
    return Line("live_call", "live_presence", ("group_id",), (group_id,))


def room(db: Conn, line: Line) -> str | None:
    """The room of the open call, or None when there is none."""
    row = db.execute(f"SELECT room FROM {line.calls} WHERE {line.where}", line.key).fetchone()
    return row["room"] if row else None


def start(db: Conn, line: Line, world_id: str | None) -> str:
    made = new_id()
    columns = (*line.columns, "room", "opened_at")
    db.execute(
        f"INSERT INTO {line.calls}({', '.join(columns)}) VALUES ({', '.join('?' * len(columns))})",
        (*line.key, made, clock.iso(clock.now(world_id))),
    )
    return made


def stamp(db: Conn, line: Line, world_id: str | None, user_id: str) -> None:
    """Join, or a beat. One row an account, however many devices it has."""
    now = clock.iso(clock.now(world_id))
    columns = (*line.columns, "user_id")
    db.execute(
        f"INSERT INTO {line.presence}({', '.join(columns)}, first_at, beat_at)"
        f" VALUES ({', '.join('?' * (len(columns) + 2))})"
        f" ON CONFLICT({', '.join(columns)}) DO UPDATE SET beat_at = excluded.beat_at",
        (*line.key, user_id, now, now),
    )


def gone_before(world_id: str | None) -> str:
    """A beat older than this means they have gone."""
    return clock.iso(clock.now(world_id) - GONE_AFTER)


def drop_gone(db: Conn, line: Line, world_id: str | None) -> None:
    db.execute(
        f"DELETE FROM {line.presence} WHERE {line.where} AND beat_at < ?",
        (*line.key, gone_before(world_id)),
    )


def close(db: Conn, line: Line) -> bool:
    """Forget the call and who was in it. False when there was no call."""
    db.execute(f"DELETE FROM {line.presence} WHERE {line.where}", line.key)
    return db.execute(f"DELETE FROM {line.calls} WHERE {line.where}", line.key).rowcount > 0


def is_open(db: Conn, group_id: str) -> bool:
    return room(db, of_group(group_id)) is not None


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
    stamp(db, of_group(group["id"]), group["world_id"], user_id)


def together(rows: list) -> bool:
    """Whether two of them were there at once for 30 seconds."""
    stays = [(clock.parse(r["first_at"]), clock.parse(r["beat_at"])) for r in rows]
    # Together is from when the later one came to the last beat both have reached.
    return any(
        min(a[1], b[1]) - max(a[0], b[0]) >= TOGETHER
        for i, a in enumerate(stays)
        for b in stays[i + 1 :]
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
    if together(there(db, group["id"])):
        events.record(db, group["id"], "call")
        plant.add(db, group["id"], None, "call")
        tulsi.add(db, group["id"], None, "call")


def settle(db: Conn, group) -> None:
    """Drop those who stopped beating, and end a call that nobody is left in."""
    line = of_group(group["id"])
    drop_gone(db, line, group["world_id"])
    if not is_open(db, group["id"]) or there(db, group["id"]):
        return
    close(db, line)
    stream.hint(policy.active_members(db, group["id"]), "call_end", group["id"])


def plan(db: Conn, now: datetime):
    """Runs on every tick. It does the work here and plans no job, because a job row
    would stay behind as a record of when each call ran."""
    groups = db.execute(
        "SELECT g.id, g.world_id, g.tz FROM live_call c JOIN grp g ON g.id = c.group_id"
        " WHERE g.world_id IS ?",
        (db.world_id,),
    ).fetchall()
    pairs = pair.open_in(db, db.world_id)
    if groups or pairs:
        with db.tx():
            for group in groups:
                settle(db, group)
                count(db, group)
            for a_id, b_id in pairs:
                pair.count(db, a_id, b_id)
                pair.settle(db, a_id, b_id, db.world_id)
    return []


def run(db: Conn, payload: dict) -> None:
    """Never called: `plan` returns nothing."""


jobs = [Job("calls_presence", plan, run)]

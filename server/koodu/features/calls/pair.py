"""One-to-one calls: the group call's presence and timing, for two people.

The pair is kept in id order. Nothing is pushed or recorded, and the rows go when the call
ends. Thirty seconds together make every plant the two share grow, as any call does. No
courtyard is told of it: its plant grew, and nothing says why.
"""

from __future__ import annotations

from datetime import timedelta

from koodu import clock, policy, stream, tulsi
from koodu.db import Conn
from koodu.features.calls import presence

RING_FOR = timedelta(seconds=45)


def key(one: str, other: str) -> tuple[str, str]:
    a_id, b_id = sorted((one, other))
    return a_id, b_id


def line(one: str, other: str) -> presence.Line:
    return presence.Line("pair_call", "pair_presence", ("a_id", "b_id"), key(one, other))


def may_call(db: Conn, user_id: str, other: str) -> bool:
    """They share a group now and neither has blocked the other."""
    return other in policy.near(db, user_id)


def there(db: Conn, one: str, other: str) -> list:
    """Who is in the call, in the order they came."""
    return db.execute(
        "SELECT p.user_id, p.first_at, p.beat_at, u.name, u.handle FROM pair_presence p"
        " JOIN app_user u ON u.id = p.user_id WHERE p.a_id = ? AND p.b_id = ?"
        " ORDER BY p.first_at, p.user_id",
        key(one, other),
    ).fetchall()


def names(db: Conn, one: str, other: str) -> list[str]:
    return [r["name"] or r["handle"] for r in there(db, one, other)]


def end(db: Conn, one: str, other: str) -> None:
    if presence.close(db, line(one, other)):
        stream.hint({one, other}, "call_end")


def count(db: Conn, one: str, other: str) -> None:
    if presence.together(there(db, one, other)):
        talked(db, one, other)


def talked(db: Conn, one: str, other: str) -> None:
    """For every group both are in, once a day for each."""
    groups = db.execute(
        "SELECT a.group_id FROM member a JOIN member b ON b.group_id = a.group_id"
        " WHERE a.user_id = ? AND b.user_id = ? AND a.left_at IS NULL AND b.left_at IS NULL"
        " AND a.removed = 0 AND b.removed = 0",
        (one, other),
    ).fetchall()
    for row in groups:
        if not tulsi.talked_today(db, row["group_id"]):
            tulsi.add(db, row["group_id"], None, "call")
            stream.hint(policy.active_members(db, row["group_id"]), "plant", row["group_id"])


def settle(db: Conn, one: str, other: str, world_id: str | None) -> None:
    """Drop those who stopped beating, and end a call that nobody is left in."""
    presence.drop_gone(db, line(one, other), world_id)
    if not there(db, one, other):
        end(db, one, other)


def open_in(db: Conn, world_id: str | None) -> list[tuple[str, str]]:
    rows = db.execute(
        "SELECT c.a_id, c.b_id FROM pair_call c JOIN app_user u ON u.id = c.a_id"
        " WHERE u.world_id IS ?",
        (world_id,),
    )
    return [(row["a_id"], row["b_id"]) for row in rows]


def end_barred(db: Conn, user_id: str) -> None:
    """After leaving, being removed or a block: end their calls with people they may no
    longer call."""
    rows = db.execute(
        "SELECT a_id, b_id FROM pair_call WHERE a_id = ? OR b_id = ?", (user_id, user_id)
    ).fetchall()
    for row in rows:
        other = row["b_id"] if row["a_id"] == user_id else row["a_id"]
        if not may_call(db, user_id, other):
            end(db, user_id, other)


def forget(db: Conn, user_id: str) -> None:
    """For a deleted account: end its calls, and the counts kept for its pairs."""
    rows = db.execute(
        "SELECT a_id, b_id FROM pair_call WHERE a_id = ? OR b_id = ?", (user_id, user_id)
    ).fetchall()
    for row in rows:
        end(db, row["a_id"], row["b_id"])
    db.execute(
        "DELETE FROM rate WHERE name = 'call_start' AND (who LIKE ? OR who LIKE ?)",
        (f"{user_id}:%", f"%:{user_id}"),
    )


def ringing(db: Conn, user_id: str, world_id: str | None) -> list[dict]:
    """Calls to answer now: opened in the last 45 seconds, the other in it, you not."""
    since = clock.iso(clock.now(world_id) - RING_FOR)
    rows = db.execute(
        "SELECT u.id, u.name, u.handle FROM pair_call c"
        " JOIN pair_presence p ON p.a_id = c.a_id AND p.b_id = c.b_id"
        " JOIN app_user u ON u.id = p.user_id"
        " WHERE (c.a_id = ? OR c.b_id = ?) AND p.user_id != ? AND p.beat_at >= ?"
        " AND c.opened_at >= ? AND NOT EXISTS (SELECT 1 FROM pair_presence m"
        "  WHERE m.a_id = c.a_id AND m.b_id = c.b_id AND m.user_id = ?)"
        " ORDER BY c.opened_at, u.id",
        (user_id, user_id, user_id, presence.gone_before(world_id), since, user_id),
    ).fetchall()
    near = policy.near(db, user_id)
    return [
        {"person": {"id": r["id"], "name": r["name"] or r["handle"]}}
        for r in rows
        if r["id"] in near
    ]

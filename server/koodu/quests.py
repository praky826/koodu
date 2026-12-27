"""Today's quest, for any feature: doing the thing counts, without a button to press.

`finish` is the only place a quest is marked done. Other people are never told who did it.
"""

from __future__ import annotations

from koodu import clock, events, tulsi
from koodu.db import Conn


def today(conn: Conn, group_id: str):
    """Today's quest row in the group's own time, or None when none was made yet."""
    group = conn.execute("SELECT world_id, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
    day = clock.local_date(group["world_id"], group["tz"]).isoformat()
    return conn.execute(
        "SELECT * FROM quest WHERE group_id = ? AND local_date = ?", (group_id, day)
    ).fetchone()


def finish(conn: Conn, quest, user_id: str) -> bool:
    """True the first time this person finishes it. Joins the caller's transaction."""
    world = conn.execute("SELECT world_id FROM grp WHERE id = ?", (quest["group_id"],)).fetchone()[
        "world_id"
    ]
    now = clock.iso(clock.now(world))
    with conn.tx():
        old = conn.execute(
            "SELECT state FROM quest_part WHERE quest_id = ? AND user_id = ?",
            (quest["id"], user_id),
        ).fetchone()
        if old and old["state"] == "done":
            return False
        conn.execute(
            "INSERT OR REPLACE INTO quest_part(quest_id, user_id, state, at)"
            " VALUES (?, ?, 'done', ?)",
            (quest["id"], user_id, now),
        )
        events.record(conn, quest["group_id"], "quest")
        tulsi.add(conn, quest["group_id"], user_id, "quest")
        return True


def did(conn: Conn, group_id: str, user_id: str, action: str) -> bool:
    """Call after sharing a moment, memory or game: finishes today's quest if it asked for
    that. action: moment | memory | call | game."""
    quest = today(conn, group_id)
    return bool(quest and quest["action"] == action and finish(conn, quest, user_id))

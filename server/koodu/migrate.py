"""Changes to a database made by an earlier version. Run before the schema (db.init)."""

from __future__ import annotations

import json
import sqlite3
from itertools import pairwise

# Drops a day (the first growth rule) to points: each stage starts where it did.
OLD_TO_NEW = ((0, 0), (1, 20), (6, 90), (15, 250), (30, 500), (60, 800))
LEAN = {"photo": "leaf", "task": "stem", "call": "branch", "elder_note": "wood"}


def _points(drops: int) -> int:
    for (d0, p0), (d1, p1) in pairwise(OLD_TO_NEW):
        if drops < d1:
            return p0 + (drops - d0) * (p1 - p0) // (d1 - d0)
    return OLD_TO_NEW[-1][1]


def _tables(conn: sqlite3.Connection) -> set[str]:
    return {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type = 'table'")}


def plant_points(conn: sqlite3.Connection) -> None:
    """`plant_day` (drops) becomes `plant` (points by kind). No plant loses a stage."""
    if "plant_day" not in _tables(conn):
        return
    from koodu.features.plant import rule  # its package imports koodu.db, which imports this

    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute(
            "CREATE TABLE IF NOT EXISTS plant (group_id TEXT PRIMARY KEY"
            " REFERENCES grp(id) ON DELETE CASCADE, state_json TEXT NOT NULL)"
        )
        days = conn.execute(
            "SELECT group_id, sum(drops), max(local_date) FROM plant_day GROUP BY group_id"
        ).fetchall()
        for group_id, drops, last in days:
            state = rule.new_state()
            pot = state["pots"][0]
            pot["g"] = _points(drops)
            # About half of all points lean some way; the group's own events say which.
            counts = dict.fromkeys(LEAN.values(), 0)
            for kind, n in conn.execute(
                "SELECT kind, count(*) FROM event WHERE group_id = ? GROUP BY kind", (group_id,)
            ).fetchall():
                if kind in LEAN:
                    counts[LEAN[kind]] += n
            total = sum(counts.values())
            for lean, n in counts.items():
                pot[lean] = pot["g"] * n // (2 * total) if total else pot["g"] // 8
            state["last"] = last
            conn.execute(
                "INSERT OR IGNORE INTO plant(group_id, state_json) VALUES (?, ?)",
                (group_id, json.dumps(state)),
            )
        conn.execute("DELETE FROM plant_share")  # it also held who did a task
        conn.execute("DROP TABLE plant_seen")  # made again with its new column
        conn.execute("DROP TABLE plant_day")
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise


def no_cousins(conn: sqlite3.Connection) -> None:
    """The cousins type is gone, so its groups become friends groups. Their chosen tasks
    move to the friends task of the same number, which keeps slots and the no-repeat rule."""
    if not {"grp", "task_day"} <= _tables(conn):
        return
    conn.execute("BEGIN IMMEDIATE")
    try:
        conn.execute(
            "UPDATE task_day SET task_id = 'r' || substr(task_id, 2)"
            " WHERE task_id GLOB 'c[0-9]*'"
            " AND group_id IN (SELECT id FROM grp WHERE type = 'cousins')"
        )
        conn.execute("UPDATE grp SET type = 'friends' WHERE type = 'cousins'")
        conn.execute("COMMIT")
    except BaseException:
        conn.execute("ROLLBACK")
        raise


def run(conn: sqlite3.Connection) -> None:
    plant_points(conn)
    no_cousins(conn)

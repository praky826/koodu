"""The sample people of a demo sandbox let Koodu read their echoes. The guest is asked."""

from __future__ import annotations

from koodu import clock


def seed(conn, demo) -> None:
    conn.executemany(
        "INSERT INTO ask_agree(user_id, yes, at) VALUES (?, 1, ?)",
        [(id, clock.iso(demo.now)) for id in demo.people.values()],
    )

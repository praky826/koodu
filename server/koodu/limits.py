"""SPEC Limits. Going over is 429. Enforced by the feature that owns the action.

Windows are fixed (aligned to the epoch), counted in the rate table.
"""

from __future__ import annotations

from datetime import UTC, datetime, timedelta

from koodu import clock
from koodu.db import Conn
from koodu.errors import ApiError

MINUTE, HOUR, DAY = 60, 3600, 86400

LIMITS: dict[str, tuple[int, int]] = {  # name: (how many, per seconds)
    "photo": (60, DAY),  # per person
    "reply": (30, MINUTE),  # per person, replies and courtyard messages together
    "invite": (10, DAY),  # per person
    "call_start": (5, HOUR),  # per group, or per pair of people
    "call_tape": (6, HOUR),  # per group: a recording started
    "sandbox": (20, HOUR),  # per address
    "elder_ring": (10, DAY),  # per grandparent: their real phone, rung by the button
    "voice": (30, DAY),  # per person
    "moment": (60, DAY),  # per person
    "memory": (30, DAY),  # per person
    "game": (10, DAY),  # per person
    "guess": (30, MINUTE),  # per person
    "topic": (40, DAY),  # per person: a new thing to talk about
    "ask_person": (10, DAY),  # per person: a question put to someone in the family
    "ask_ai": (60, HOUR),  # per person: anything that makes new AI text or speech
}


def take(db: Conn, name: str, who: str) -> None:
    """Count one; raise 429 when the limit is already used up."""
    most, seconds = LIMITS[name]
    stamp = int(clock.now().timestamp())
    start = clock.iso(datetime.fromtimestamp(stamp - stamp % seconds, UTC))
    with db.tx():
        row = db.execute(
            "SELECT n FROM rate WHERE name = ? AND who = ? AND window_start = ?",
            (name, who, start),
        ).fetchone()
        if row and row["n"] >= most:
            raise ApiError(429)
        db.execute(
            "INSERT INTO rate(name, who, window_start, n) VALUES (?, ?, ?, 1)"
            " ON CONFLICT(name, who, window_start) DO UPDATE SET n = n + 1",
            (name, who, start),
        )


def forget_old(db: Conn) -> None:
    db.execute(
        "DELETE FROM rate WHERE window_start < ?", (clock.iso(clock.now() - timedelta(days=2)),)
    )

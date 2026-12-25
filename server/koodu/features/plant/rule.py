"""The growth rule (CONTRACTS 6, SPEC R11). Only koodu.plant uses it.

Nothing else knows these numbers.
"""

from __future__ import annotations

from datetime import date

STARTS = (0, 1, 6, 15, 30)  # drops at which each stage begins


def plant_state(days: dict[date, int]) -> tuple[int, int, int | None]:
    """(stage, drops, next_at); next_at is None at the last stage."""
    drops = sum(days.values())
    stage = sum(1 for start in STARTS if drops >= start) - 1
    next_at = STARTS[stage + 1] if stage + 1 < len(STARTS) else None
    return stage, drops, next_at


def day_drops(sharers: int, had_call: bool) -> int:
    if had_call or sharers >= 2:
        return 2
    return 1 if sharers else 0

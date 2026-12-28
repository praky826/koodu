"""How a courtyard's plant looks after quiet dates in a row (`tulsi.py`).

One quiet date shows nothing: people have lives. After two its leaves droop, after five more
of them do. The next date that people keep in touch makes it fresh again. It never loses a
day it grew, and it never dies.
"""

from __future__ import annotations

DRY = 2  # quiet dates in a row before its leaves droop
DRIEST = 5  # and before most of them do


def level(missed: int) -> str:
    if missed >= DRIEST:
        return "long"
    return "quiet" if missed >= DRY else "active"


def of(missed: int, back: bool) -> dict:
    """What anyone in the group may see. `back`: dates were missed until today."""
    return {"vitality": level(missed), "recovering": back and not missed}

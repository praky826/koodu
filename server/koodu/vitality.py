"""How dry a courtyard's plant looks: how many dates in a row were missed (`tulsi.py`).

One missed date dries it so that everybody sees it, more dry it further. The next date that
is kept makes it fresh again. A plant never dies.
"""

from __future__ import annotations

DRY = 1  # missed dates in a row before its leaves dry
DRIEST = 2  # and before most of them have


def level(missed: int) -> str:
    if missed >= DRIEST:
        return "long"
    return "quiet" if missed >= DRY else "active"


def of(missed: int, back: bool) -> dict:
    """What anyone in the group may see. `back`: dates were missed until today."""
    return {"vitality": level(missed), "recovering": back and not missed}

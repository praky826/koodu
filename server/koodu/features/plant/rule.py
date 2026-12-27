"""The growth rule (CONTRACTS 6, SPEC R11). Only koodu.plant uses it.

Pure functions on a plain dict, so it can be saved as JSON. Nothing else on the server
knows these numbers; the drawing (web/src/ui/plant/shape.ts) turns points into a shape.

    state = {"pots": [{"g", "stem", "leaf", "branch", "wood"}], "last": day or None,
             "today": {"day", "did": [kinds], "by": user id or None, "together": bool} or None}

`g` is every point of a pot. The other four are the part of it that leans one way.
"""

from __future__ import annotations

from copy import deepcopy
from datetime import date

# What each kind of activity gives, once a day, and the way it leans.
KINDS = {
    "snap": (8, "leaf"),
    "instant": (5, "leaf"),
    "task": (10, "stem"),
    "call": (15, "branch"),
    "elder": (10, "wood"),
}
PHOTOS = ("snap", "instant")
TOGETHER = 7  # photos from two people on one day
FIRST = 15  # the first activity of a day
QUIET, QUIET_MOST = 4, 5  # for each quiet day before it, and how many of them count
STARTS = (0, 1, 90, 250, 500)  # points in a pot at which each stage begins
FULL = 800  # the next active day starts a seedling beside it


def new_pot() -> dict:
    return {"g": 0, "stem": 0, "leaf": 0, "branch": 0, "wood": 0}


def new_state() -> dict:
    return {"pots": [new_pot()], "last": None, "today": None}


def stage(state: dict) -> int:
    """The highest ever reached. Pots only gain points, so that is the best pot's."""
    best = max(pot["g"] for pot in state["pots"])
    return sum(1 for start in STARTS if best >= start) - 1


def apply(state: dict, day: date, kind: str, actor: str | None = None) -> dict:
    """The state after this activity. `actor` matters for photos only: the bonus for two
    people must not tell anyone who did a task or was on a call."""
    points, lean = KINDS[kind]
    state = deepcopy(state)
    today = state["today"]
    if today is None or day.isoformat() > today["day"]:
        if state["pots"][-1]["g"] >= FULL:
            state["pots"].append(new_pot())
        gain = FIRST
        if state["last"]:
            quiet = (day - date.fromisoformat(state["last"])).days - 1
            gain += QUIET * max(0, min(quiet, QUIET_MOST))
        state["pots"][-1]["g"] += gain
        state["last"] = day.isoformat()
        today = state["today"] = {
            "day": day.isoformat(),
            "did": [],
            "by": None,
            "together": False,
        }
    pot = state["pots"][-1]
    if kind not in today["did"]:
        today["did"].append(kind)
        pot["g"] += points
        pot[lean] += points
    if kind in PHOTOS:
        if today["by"] is None:
            today["by"] = actor
        elif actor != today["by"] and not today["together"]:
            today["together"] = True
            pot["g"] += TOGETHER
            pot["leaf"] += TOGETHER
    return state


def showing(state: dict, day: date) -> dict:
    """What the rest of the day looks like. A call and a grandparent's message leave no
    trace, so nobody can read a call history from the plant."""
    today = state["today"]
    did = today["did"] if today and today["day"] == day.isoformat() else []
    return {"light": "snap" in did, "dew": "instant" in did, "wet": "task" in did}

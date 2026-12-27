"""How a family's tulsi grows (CONTRACTS 6, SPEC R11): from seed to full in 30 good days.

A good day is one on which everyone in the family did something. The first activity of a
day brings the whole day's growth at once. After midnight the day is judged: if anyone was
quiet, that growth is taken back, the plant loses half a day more, and one cause says why.
A counted group call makes a good day for all: who was on it is never kept (R13).

Pure functions on the same dict as `rule.py`, with two more keys:

    "checked": the first day not judged yet, "trouble": {"cause", "day"} or None

`today` also holds "start", the pots as they were when the day began.
"""

from __future__ import annotations

from collections.abc import Callable
from copy import deepcopy
from datetime import date, timedelta

from koodu.features.plant.rule import FULL, new_pot

DAYS = 30
GROWTH = -(-FULL // DAYS)  # 27: the 30th good day fills the pot
SETBACK = 13
LONG_AGO = FULL // SETBACK + 1  # days after which nothing more can be lost
CAUSES = ("thirst", "sun", "pests", "wind", "cold")
# Which way each kind leans the day's growth. All five together stay below GROWTH.
LEANS = {
    "snap": (3, "leaf"),
    "instant": (2, "leaf"),
    "task": (4, "stem"),
    "call": (6, "branch"),
    "elder": (4, "wood"),
}


def cause(seed: int, day: date) -> str:
    """One a day. All five come round before any returns, and no two days running match."""
    return CAUSES[(seed + 2 * day.toordinal()) % len(CAUSES)]


def apply(state: dict, day: date, kind: str) -> dict:
    """The state after this activity. The days before it must have been judged."""
    points, lean = LEANS[kind]
    state = deepcopy(state)
    today = state["today"]
    if today is None or day.isoformat() > today["day"]:
        start = deepcopy(state["pots"])
        if state["pots"][-1]["g"] >= FULL:
            state["pots"].append(new_pot())
        pot = state["pots"][-1]
        pot["g"] = min(FULL, pot["g"] + GROWTH)
        state["last"] = day.isoformat()
        state["trouble"] = None  # looked after again
        today = state["today"] = {
            "day": day.isoformat(),
            "did": [],
            "by": None,
            "together": False,
            "start": start,
        }
    if kind not in today["did"]:
        today["did"].append(kind)
        state["pots"][-1][lean] += points
    return state


def _set_back(state: dict, day: date, seed: int) -> None:
    today = state["today"]
    if today and today["day"] == day.isoformat() and "start" in today:
        state["pots"] = today["start"]
    pot = state["pots"][-1]
    if pot["g"] <= 0:  # a seed waits
        return
    left = max(1, pot["g"] - SETBACK)  # it never dies
    state["pots"][-1] = {part: n * left // pot["g"] for part, n in pot.items()}
    state["trouble"] = {"cause": cause(seed, day), "day": day.isoformat()}


def judge(state: dict, today: date, everyone: Callable[[date], bool], seed: int) -> dict:
    """The state once every day before `today` has been judged. `everyone` says whether the
    whole family did something on a day; it is asked only about days with an activity."""
    state = deepcopy(state)
    checked = state.get("checked")
    state["checked"] = today.isoformat()
    state.setdefault("trouble", None)
    if checked is None:  # new, or from before this rule: nothing is held against it
        return state
    day = max(date.fromisoformat(checked), today - timedelta(days=LONG_AGO))
    active = state["today"] and state["today"]["day"]
    while day < today:
        called = day.isoformat() == active and "call" in state["today"]["did"]
        if not called and (day.isoformat() != active or not everyone(day)):
            _set_back(state, day, seed)
        day += timedelta(days=1)
    if active and active < today.isoformat():
        state["today"] = None
    return state

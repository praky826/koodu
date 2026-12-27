"""The plant every screen draws. How much it grows is decided by `growth.py`, and which
plant it is by `species.py`: every species grows by exactly this rule.

It lives beside the old drops rule (`plant.py`), which is untouched. Points are never
taken away. Who sent today's first photo is kept for that day only.
"""

from __future__ import annotations

import hashlib
import json
from datetime import date

from koodu import clock, events, growth, species, vitality

LEAN = {  # the part of the plant that each kind of contact grows
    "snap": "leaf",
    "instant": "leaf",
    "moment": "leaf",
    "memory": "wood",
    "quest": "stem",
    "task": "stem",
    "game": "branch",
    "call": "branch",
    "elder": "wood",
}
AT = (0, 1, 90, 250, 500)  # points at which each stage begins
FULL = 800  # the first contact of a day on a full pot starts a new one
SOAKED = 100
# Old drops and the points they stand for; evenly in between.
FROM_DROPS = ((0, 0), (1, 1), (6, 90), (15, 250), (30, 500), (60, 800))
SPLIT = {"stem": 0.22, "leaf": 0.24, "branch": 0.24, "wood": 0.08}


# --- the rule ------------------------------------------------------------------------


def stage_of(points: float) -> int:
    return sum(1 for start in AT if points >= start) - 1


def progress(points: float) -> float:
    """How far to the next stage, 0 to 1, rounded so that nobody can count points."""
    ends = (*AT[1:], FULL)
    stage = stage_of(points)
    span = ends[stage] - AT[stage]
    return min(1.0, round((points - AT[stage]) / span * 10) / 10)


def new_pot() -> dict:
    return {"g": 0, "stem": 0, "leaf": 0, "branch": 0, "wood": 0}


def grow(st: dict, kind: str, points: float) -> None:
    """Add what the day's score went up by. Nothing is ever taken away."""
    pot = st["pots"][-1]
    if points > 0 and not st["did"] and pot["g"] >= FULL:
        pot = new_pot()
        st["pots"].append(pot)
    pot["g"] = round(pot["g"] + points, 2)
    pot[LEAN[kind]] = round(pot[LEAN[kind]] + points, 2)
    st["did"][kind] = 1
    st["stage"] = stage_of(pot["g"])  # of the pot that is growing now, not of a full one
    st["quiet"] = 0


def pot_from_drops(drops: int) -> dict:
    points = FROM_DROPS[-1][1]
    for (low, a), (high, b) in zip(FROM_DROPS, FROM_DROPS[1:], strict=False):
        if drops <= high:
            points = a + (b - a) * (drops - low) / (high - low)
            break
    points = round(points, 2)
    return {"g": points} | {part: round(points * share, 2) for part, share in SPLIT.items()}


# --- the tables ----------------------------------------------------------------------


def _seed(group_id: str) -> int:
    return int(hashlib.sha256(group_id.encode()).hexdigest()[:8], 16) % 1000 + 1


def _load(db, group_id: str, today: date) -> dict:
    """The group's tulsi as of today. A group with no row starts from its old drops."""
    row = db.execute("SELECT * FROM tulsi WHERE group_id = ?", (group_id,)).fetchone()
    if row is None:
        # Days before today only: whatever happens today is counted by `add` itself.
        old = db.execute(
            "SELECT COALESCE(SUM(drops), 0) AS drops, MIN(local_date) AS first,"
            " MAX(local_date) AS last FROM plant_day"
            " WHERE group_id = ? AND drops > 0 AND local_date < ?",
            (group_id, today.isoformat()),
        ).fetchone()
        pot = pot_from_drops(old["drops"])
        st = {"pots": [pot], "seed": None, "stage": stage_of(pot["g"]), "water": SOAKED}
        last, started, same_day = old["last"], old["first"], False
    else:
        saved = json.loads(row["pots_json"])
        st = {
            "pots": saved["pots"],
            "seed": saved.get("seed"),
            "stage": stage_of(saved["pots"][-1]["g"]),
            "water": row["water"],
        }
        last, started, same_day = row["last_date"], row["started"], row["day"] == today.isoformat()
    st["quiet"] = max((today - date.fromisoformat(last)).days, 0) if last else 0
    st["last"] = last
    st["started"] = started or today.isoformat()
    st["did"] = json.loads(row["did_json"]) if same_day else {}
    st["by"] = row["first_photo_by"] if same_day else None
    st["together"] = row["together"] if same_day else 0
    return st


def _today(db, group_id: str) -> date:
    group = db.execute("SELECT world_id, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
    return clock.local_date(group["world_id"], group["tz"])


def add(db, group_id: str, user_id: str | None, kind: str, *, together: bool = False) -> dict:
    """One real contact. user_id is None for a call and for the grandparent. `together`
    marks something two people did with each other. Joins the caller's transaction."""
    if kind not in LEAN:
        raise ValueError(f"unknown tulsi kind: {kind}")
    with db.tx():
        today = _today(db, group_id)
        st = _load(db, group_id, today)
        before, pots = st["stage"], len(st["pots"])
        gained = growth.record(db, group_id, today, user_id, kind, together)
        grow(st, kind, gained * growth.RULE.points_per_score)
        db.execute(
            "INSERT OR REPLACE INTO tulsi(group_id, pots_json, stage, water, last_date, started,"
            " day, did_json, first_photo_by, together) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)",
            (
                group_id,
                json.dumps({"seed": st["seed"], "pots": st["pots"]}),
                st["stage"],
                SOAKED,
                today.isoformat(),
                st["started"],
                today.isoformat(),
                json.dumps(st["did"]),
            ),
        )
        bloomed = growth.bloom(db, group_id, today)
        if bloomed:
            events.record(db, group_id, "bloom")
        return {
            "grew": gained > 0,
            "new_stage": st["stage"] > before,
            "new_pot": len(st["pots"]) > pots,
            "bloomed": bloomed,
        }


def best_stage(db, group_id: str) -> int:
    """The furthest any of the group's pots ever came. Starting a new pot locks nothing."""
    return max(stage_of(p["g"]) for p in _load(db, group_id, _today(db, group_id))["pots"])


def state(db, group_id: str) -> dict:
    """What anyone in the group may see: nothing about who. Changes nothing."""
    st = _load(db, group_id, _today(db, group_id))
    did = st["did"]
    return {
        "water": SOAKED,  # the old meter: how fresh it looks is `vitality` now
        "quiet": st["quiet"],
        "stage": st["stage"],
        "seed": st["seed"] if st["seed"] is not None else _seed(group_id),
        "pots": st["pots"],
        "today": {
            "light": bool({"snap", "moment"} & did.keys()),
            "dew": bool({"instant", "memory"} & did.keys()),
            "wet": bool({"task", "quest"} & did.keys()),
        },
        "blooming": growth.blooming(db, group_id, _today(db, group_id)),
        "progress": progress(st["pots"][-1]["g"]),
        **vitality.of(db, group_id, _today(db, group_id), st["last"]),
        **species.of(db, group_id),
    }


def forget_day(db) -> None:
    """Nightly, for `db.world_id`: who took part is dropped once its week has passed."""
    growth.forget(db)

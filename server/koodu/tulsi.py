"""The tulsi every screen draws: points, pots and water (UI-PLAN-v2, "Tulsi rule").

It lives beside the old drops rule (`plant.py`), which is untouched. Points are never
taken away. Who sent today's first photo is kept for that day only.
"""

from __future__ import annotations

import hashlib
import json
from datetime import date

from koodu import clock

POINTS = {"snap": 8, "instant": 5, "task": 10, "call": 15, "elder": 10}
LEAN = {"snap": "leaf", "instant": "leaf", "task": "stem", "call": "branch", "elder": "wood"}
WATER = {"snap": 25, "instant": 25, "task": 25, "call": 40, "elder": 25}
AT = (0, 1, 90, 250, 500)  # points at which each stage begins
FULL = 800  # the first contact of a day on a full pot starts a new one
FIRST, QUIET, QUIET_DAYS, TOGETHER = 15, 4, 5, 7
DRY_PER_DAY, DRIEST, REVIVED, SOAKED = 12, 4, 45, 100
# Old drops and the points they stand for; evenly in between.
FROM_DROPS = ((0, 0), (1, 1), (6, 90), (15, 250), (30, 500), (60, 800))
SPLIT = {"stem": 0.22, "leaf": 0.24, "branch": 0.24, "wood": 0.08}


# --- the rule ------------------------------------------------------------------------


def stage_of(points: float) -> int:
    return sum(1 for start in AT if points >= start) - 1


def new_pot() -> dict:
    return {"g": 0, "stem": 0, "leaf": 0, "branch": 0, "wood": 0}


def apply(st: dict, kind: str, who: str | None) -> None:
    """One activity. `st` is {pots, stage, quiet, did: {kind: 1}, by, together}."""
    first = not st["did"]
    pot = st["pots"][-1]
    if first and pot["g"] >= FULL:
        pot = new_pot()
        st["pots"].append(pot)

    def plus(points: int, part: str | None = None) -> None:
        pot["g"] = round(pot["g"] + points, 2)
        if part:
            pot[part] = round(pot[part] + points, 2)

    if kind not in st["did"]:
        plus(POINTS[kind], LEAN[kind])
        if first:
            plus(FIRST)
            if st["quiet"]:
                plus(QUIET * min(st["quiet"], QUIET_DAYS))
        st["did"][kind] = 1
    if kind in ("snap", "instant"):
        if st["by"] is None:
            st["by"] = who
        elif st["by"] != who and not st["together"]:
            st["together"] = 1
            plus(TOGETHER, "leaf")
    st["stage"] = max(st["stage"], stage_of(pot["g"]))
    st["quiet"] = 0


def water_after(water: int, quiet: int) -> int:
    """The water left after `quiet` days without a contact."""
    return max(DRIEST, water - DRY_PER_DAY * quiet) if quiet else water


def water_with(water: int, kind: str) -> int:
    return max(REVIVED, min(SOAKED, water + WATER[kind]))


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
            "stage": row["stage"],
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


def add(db, group_id: str, user_id: str | None, kind: str) -> None:
    """kind: snap | instant | task | call | elder. user_id only matters for a photo;
    pass None for a call and for the grandparent. Joins the caller's transaction."""
    if kind not in POINTS:
        raise ValueError(f"unknown tulsi kind: {kind}")
    with db.tx():
        today = _today(db, group_id)
        st = _load(db, group_id, today)
        water = water_after(st["water"], st["quiet"])
        apply(st, kind, user_id)
        db.execute(
            "INSERT OR REPLACE INTO tulsi(group_id, pots_json, stage, water, last_date, started,"
            " day, did_json, first_photo_by, together) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                group_id,
                json.dumps({"seed": st["seed"], "pots": st["pots"]}),
                st["stage"],
                water_with(water, kind),
                today.isoformat(),
                st["started"],
                today.isoformat(),
                json.dumps(st["did"]),
                st["by"],
                st["together"],
            ),
        )


def state(db, group_id: str) -> dict:
    """What anyone in the group may see: nothing about who. Changes nothing."""
    st = _load(db, group_id, _today(db, group_id))
    did = st["did"]
    return {
        "water": water_after(st["water"], st["quiet"]),
        "quiet": st["quiet"],
        "stage": st["stage"],
        "seed": st["seed"] if st["seed"] is not None else _seed(group_id),
        "pots": st["pots"],
        "today": {"light": "snap" in did, "dew": "instant" in did, "wet": "task" in did},
    }


def forget_day(db) -> None:
    """Nightly, for `db.world_id`: drop who sent the first photo of a day that has passed."""
    with db.tx():
        rows = db.execute(
            "SELECT t.group_id, t.day, g.tz FROM tulsi t JOIN grp g ON g.id = t.group_id"
            " WHERE g.world_id IS ? AND t.first_photo_by IS NOT NULL",
            (db.world_id,),
        ).fetchall()
        for row in rows:
            if row["day"] < clock.local_date(db.world_id, row["tz"]).isoformat():
                db.execute(
                    "UPDATE tulsi SET first_photo_by = NULL WHERE group_id = ?", (row["group_id"],)
                )

"""Collective growth: how much a day together is worth, and when a group's plant flowers.
How old the plant is, day 1 to day 30, is counted in `tulsi.py`.

    G = P + V + C, at most 10 a day
    P (6)  how many different people took part, against a fair target for the group's size
    V (2)  how many different kinds of thing happened, up to three
    C (2)  whether people did something with each other

Doing the same thing again adds nothing, and one person counts once a day. The score only
ever goes up within a day and is never shown. Who took part is never returned to anyone
and is deleted once the week has passed.
"""

from __future__ import annotations

import json
import math
from dataclasses import dataclass
from datetime import date, timedelta

from koodu import clock


@dataclass(frozen=True)
class Rule:
    participation: float = 6
    variety: float = 2
    togetherness: float = 2
    kinds_for_full_variety: int = 3
    least_target: int = 2
    most_target: int = 6
    target_share: float = 0.5
    points_per_score: float = 3  # what one point of the day's score adds to the pot
    # Flowering together: this share of the group, on this many days, within one week.
    bloom_share: float = 0.6
    bloom_days: int = 3


RULE = Rule()

CATEGORY = {
    "snap": "photo",
    "instant": "photo",
    "moment": "photo",
    "memory": "memory",
    "quest": "quest",
    "task": "quest",
    "call": "talk",
    "game": "game",
    "elder": "elder",
}


def target(members: int, rule: Rule = RULE) -> int:
    fair = math.ceil(members * rule.target_share)
    return max(1, min(members, max(rule.least_target, min(rule.most_target, fair))))


def score(people: int, members: int, kinds: int, together: bool, rule: Rule = RULE) -> float:
    p = rule.participation * min(people / target(members, rule), 1)
    v = rule.variety * min(kinds / rule.kinds_for_full_variety, 1)
    return round(p + v + (rule.togetherness if together else 0), 3)


def week_of(day: date) -> date:
    """The Sunday this week began."""
    return day - timedelta(days=(day.weekday() + 1) % 7)


def _members(db, group_id: str) -> int:
    return db.execute(
        "SELECT COUNT(*) AS n FROM member WHERE group_id = ? AND left_at IS NULL AND removed = 0",
        (group_id,),
    ).fetchone()["n"]


def record(db, group_id: str, today: date, user_id: str | None, kind: str, together: bool) -> float:
    """Count one contact; give back how much the day's score rose (0 for a repeat)."""
    day = today.isoformat()
    if user_id:
        db.execute(
            "INSERT OR IGNORE INTO growth_share(group_id, local_date, user_id) VALUES (?, ?, ?)",
            (group_id, day, user_id),
        )
    row = db.execute(
        "SELECT * FROM growth_day WHERE group_id = ? AND local_date = ?", (group_id, day)
    ).fetchone()
    kinds = set(json.loads(row["kinds_json"])) if row else set()
    kinds.add(CATEGORY[kind])
    people = db.execute(
        "SELECT COUNT(*) AS n FROM growth_share WHERE group_id = ? AND local_date = ?",
        (group_id, day),
    ).fetchone()["n"]
    # Who was in a call or on the phone is not stored, only that it happened.
    if "talk" in kinds:
        people = max(people, 2)
    if "elder" in kinds:
        people += 1
    with_others = together or kind == "call" or bool(row and row["together"])
    old = row["score"] if row else 0
    new = max(old, score(people, _members(db, group_id), len(kinds), with_others))
    db.execute(
        "INSERT OR REPLACE INTO growth_day(group_id, local_date, kinds_json, together, score)"
        " VALUES (?, ?, ?, ?, ?)",
        (group_id, day, json.dumps(sorted(kinds)), int(with_others), new),
    )
    return new - old


def bloom(db, group_id: str, today: date) -> bool:
    """True the first time in a week that enough of the group has taken part."""
    start = week_of(today)
    span = (group_id, start.isoformat(), today.isoformat())
    found = db.execute(
        "SELECT COUNT(DISTINCT user_id) AS people, COUNT(DISTINCT local_date) AS days"
        " FROM growth_share WHERE group_id = ? AND local_date BETWEEN ? AND ?",
        span,
    ).fetchone()
    members = _members(db, group_id)
    if members < 2 or found["days"] < RULE.bloom_days:
        return False
    if found["people"] < max(2, math.ceil(members * RULE.bloom_share)):
        return False
    return (
        db.execute(
            "INSERT OR IGNORE INTO growth_bloom(group_id, week, created_at) VALUES (?, ?, ?)",
            (group_id, start.isoformat(), today.isoformat()),
        ).rowcount
        == 1
    )


def blooming(db, group_id: str, today: date) -> bool:
    """Whether the group flowered together this week. The growth itself always stays."""
    return (
        db.execute(
            "SELECT 1 FROM growth_bloom WHERE group_id = ? AND week = ?",
            (group_id, week_of(today).isoformat()),
        ).fetchone()
        is not None
    )


def forget(db) -> None:
    before = (week_of(clock.now(db.world_id).date()) - timedelta(days=1)).isoformat()
    with db.tx():
        db.execute(
            "DELETE FROM growth_share WHERE local_date < ? AND group_id IN"
            " (SELECT id FROM grp WHERE world_id IS ?)",
            (before, db.world_id),
        )

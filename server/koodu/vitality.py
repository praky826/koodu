"""How fresh a courtyard's plant looks: how lately its people did things together.

This is apart from growth (`growth.py`, `tulsi.py`), which it never reads into or changes:
stages, points and pots stay whatever happens. Here is only how long it has been quiet.

Quiet days add up, and a day together takes some of them away: the fuller the day (its
growth score, 0 to 10), the more. So one small act does not undo a long quiet, a few good
days do. A plant never dies: past `longest` it does not get any drier.
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, timedelta


@dataclass(frozen=True)
class Rule:
    quiet_after: float = 3  # whole days with nothing, before a few outer leaves droop
    sleeping_after: float = 7  # before some leaves dry and curl
    long_after: float = 14  # before more of them do
    longest: float = 18
    days_back_per_score: float = 0.8  # what one point of a day's score wins back
    look_back: int = 90


RULE = Rule()


def level(tired: float, rule: Rule = RULE) -> str:
    if tired >= rule.long_after:
        return "long"
    if tired >= rule.sleeping_after:
        return "sleeping"
    return "quiet" if tired >= rule.quiet_after else "active"


def tiredness(days: dict[date, float], today: date, rule: Rule = RULE) -> float:
    """`days`: each day something happened, with its score. Today counts only for the good."""
    tired = 0.0
    day = min(days, default=today)
    while day <= today:
        if days.get(day, 0) > 0:
            tired = max(0.0, tired - days[day] * rule.days_back_per_score)
        elif day < today:
            tired = min(rule.longest, tired + 1)
        day += timedelta(days=1)
    return tired


def of(db, group_id: str, today: date, last: str | None) -> dict:
    """What anyone in the group may see. `last` is the day of the last contact, for
    courtyards from before scores were kept."""
    since = today - timedelta(days=RULE.look_back)
    days = {
        date.fromisoformat(row["local_date"]): row["score"]
        for row in db.execute(
            "SELECT local_date, score FROM growth_day WHERE group_id = ? AND local_date >= ?",
            (group_id, since.isoformat()),
        )
    }
    if last:
        days.setdefault(max(date.fromisoformat(last), since), 10)
    now = level(tiredness(days, today))
    fresh = any(today - timedelta(days=1) <= day <= today for day in days)
    return {"vitality": now, "recovering": now != "active" and fresh}

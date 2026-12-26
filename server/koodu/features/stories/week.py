"""The week and its question. One calendar for everyone, so all see the same question."""

from __future__ import annotations

import json
from datetime import date, timedelta
from functools import cache
from zoneinfo import ZoneInfo

from koodu import clock, config

ZONE = ZoneInfo("Asia/Kolkata")
FIRST_SUNDAY = date(2023, 1, 1)


@cache
def questions() -> list[str]:
    path = config.ROOT / "content" / "questions.en.json"
    return [q["id"] for q in json.loads(path.read_text(encoding="utf-8"))["questions"]]


def current(world_id: str | None) -> tuple[str, str]:
    """(the Sunday this week started, its question id)."""
    today = clock.now(world_id).astimezone(ZONE).date()
    sunday = today - timedelta(days=(today.weekday() + 1) % 7)
    bank = questions()
    return sunday.isoformat(), bank[(sunday - FIRST_SUNDAY).days // 7 % len(bank)]

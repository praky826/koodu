"""content/demo/: who is in a sandbox, what they said and the drawn pictures."""

from __future__ import annotations

import json
from datetime import datetime, time, timedelta
from functools import cache
from zoneinfo import ZoneInfo

from koodu import config

ZONE = ZoneInfo("Asia/Kolkata")  # the sample people and groups live here


def _folder():
    return config.ROOT / "content" / "demo"


@cache
def data() -> dict:
    return json.loads((_folder() / "sample.json").read_text(encoding="utf-8"))


def picture(name: str) -> bytes:
    return (_folder() / f"{name}.webp").read_bytes()


def next_saturday(now: datetime) -> datetime:
    """The next Saturday 20:00 group time after `now`: when wrapped is built."""
    local = now.astimezone(ZONE)
    saturday = local.date() + timedelta(days=(5 - local.weekday()) % 7)
    end = datetime.combine(saturday, time(20), ZONE)
    return end if end > local else end + timedelta(days=7)


def week_of(now: datetime) -> str:
    """The Sunday the stories week started (CONTRACTS 8)."""
    today = now.astimezone(ZONE).date()
    return (today - timedelta(days=(today.weekday() + 1) % 7)).isoformat()


def key_of(handle: str) -> str | None:
    """A sample person's handle is "~amma.<world>"; nobody can sign up with a "~"."""
    return handle[1:].split(".")[0] if handle.startswith("~") else None

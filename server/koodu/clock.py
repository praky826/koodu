"""The only source of time. Sandboxes add their world's offset_s (CONTRACTS 4).

Tests can freeze or shift the clock. Nothing else may read the system time.
"""

from __future__ import annotations

from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

_frozen: datetime | None = None
_shift = timedelta()

_FORMAT = "%Y-%m-%dT%H:%M:%S.%fZ"


def real_now() -> datetime:
    """Time before any sandbox offset, with the test override applied."""
    if _frozen is not None:
        return _frozen
    return datetime.now(UTC) + _shift


def now(world_id: str | None = None) -> datetime:
    moment = real_now()
    if world_id is None:
        return moment
    from koodu import db

    with db.read() as conn:
        row = conn.execute("SELECT offset_s FROM world WHERE id = ?", (world_id,)).fetchone()
    return moment + timedelta(seconds=row["offset_s"] if row else 0)


def local_date(world_id: str | None, tz: str) -> date:
    return now(world_id).astimezone(ZoneInfo(tz)).date()


def iso(moment: datetime) -> str:
    """UTC ISO 8601 with a fixed width, so stored times compare correctly as text."""
    return moment.astimezone(UTC).strftime(_FORMAT)


def parse(text: str) -> datetime:
    moment = datetime.fromisoformat(text)
    return moment if moment.tzinfo else moment.replace(tzinfo=UTC)


def set_test_time(moment: datetime, *, frozen: bool = False) -> None:
    """For tests and POST /api/test/clock. Time keeps flowing unless frozen."""
    global _frozen, _shift
    moment = moment.astimezone(UTC)
    if frozen:
        _frozen, _shift = moment, timedelta()
    else:
        _frozen, _shift = None, moment - datetime.now(UTC)


def advance(seconds: float) -> None:
    global _frozen, _shift
    if _frozen is not None:
        _frozen += timedelta(seconds=seconds)
    else:
        _shift += timedelta(seconds=seconds)


def reset() -> None:
    global _frozen, _shift
    _frozen, _shift = None, timedelta()

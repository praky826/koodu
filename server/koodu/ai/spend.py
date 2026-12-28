"""Spend guard (CONTRACTS 5): no cap can be passed, even by requests at the same moment.

Amounts are millionths of a rupee. A hold is checked and written in one transaction, so
the ledger counts the most a request could cost before the request is made. A hold that
is never settled stays charged.

Real people's spending counts to its feature. A sandbox's counts to `sandbox`, with a
limit for each world. Both count to the day and to the global cap.
"""

from __future__ import annotations

import logging
import sqlite3
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from koodu import clock, config, db
from koodu.ids import new_id

log = logging.getLogger("koodu.ai.spend")

RUPEE = 1_000_000

# Prices from SPEC Budget and docs.sarvam.ai, excluding GST, in millionths of a rupee.
PRICES = {
    "sarvam-105b-conversations": {"in": 10, "out": 25},  # per token
    "gemma4": {"in": 35, "out": 90},  # per token
    "sarvam-prism": {"in": 4, "out": 0},  # per token
    "translate": 2_000,  # per character
    "tts": 2_000,  # per character
    "stt": 490_000,  # per minute, billed per second
    "dictate": 500_000,  # per minute, silence included
}

# Caps from SPEC Budget, in rupees.
CAPS = {
    "i18n": 310,
    "fixed_audio": 50,
    "dev": 250,
    "number": 120,
    "agent": 900,
    "stt": 130,
    "translate_user": 200,
    "wrapped_audio": 200,
    "text": 25,
    "gate": 10,
    "describe": 30,
    "family": 60,  # a grandparent's questions about the family: choosing and answering
    "starter": 20,  # something to ask them about a photo, made once for each
    "sandbox": 100,
}
GLOBAL_CAP = 2_500
DAY_CAP = 250
NOT_IN_THE_DAY = "i18n"  # the one-time catalogue build
WORLD_CAP = 3
# Per person per day: 3 minutes of speech input, 2,000 characters translated.
PERSON_CAPS = {
    "stt": 3 * PRICES["dictate"],  # the dearer of the two, so 3 minutes fit
    "translate_user": 2_000 * PRICES["translate"],
}
NO_CREDITS = timedelta(minutes=10)
WARN_AT = (0.5, 0.8)
_ZONE = ZoneInfo("Asia/Kolkata")  # where a day starts

_stopped_at: datetime | None = None


def no_credits() -> None:
    """Sarvam answered 402: stop every call for 10 minutes."""
    global _stopped_at
    _stopped_at = clock.now()
    log.error("ALERT credits: Sarvam answered 402, calls stop for 10 minutes")


def _stopped() -> bool:
    if config.settings().sarvam_stop:
        return True
    return _stopped_at is not None and timedelta() <= clock.now() - _stopped_at < NO_CREDITS


def _total(conn, where: str = "1", *args) -> int:
    sql = "SELECT coalesce(sum(micro_inr), 0) FROM ai_spend WHERE state != 'released' AND "
    return conn.execute(sql + where, args).fetchone()[0]


def _hold(feature: str, micro_inr: int, user_id: str | None, world_id: str | None) -> str | None:
    now = clock.now()
    midnight = now.astimezone(_ZONE).replace(hour=0, minute=0, second=0, microsecond=0)
    today = clock.iso(midnight)
    booked = "sandbox" if world_id else feature
    with db.write() as conn:
        everything = _total(conn)
        day = _total(conn, "created_at >= ? AND feature != ?", today, NOT_IN_THE_DAY)
        limits = [
            ("global", everything, GLOBAL_CAP * RUPEE),
            ("feature", _total(conn, "feature = ?", booked), CAPS[booked] * RUPEE),
        ]
        if booked != NOT_IN_THE_DAY:
            limits.append(("day", day, DAY_CAP * RUPEE))
        if world_id:
            limits.append(("world", _total(conn, "world_id = ?", world_id), WORLD_CAP * RUPEE))
        elif user_id and feature in PERSON_CAPS:
            mine = _total(
                conn, "user_id = ? AND feature = ? AND created_at >= ?", user_id, feature, today
            )
            limits.append(("person", mine, PERSON_CAPS[feature]))
        for name, used, cap in limits:
            if used + micro_inr > cap:
                log.info("spend refused: %s cap, feature %s", name, booked)
                return None
        for name, used, cap in limits:
            if name not in ("global", "day"):
                continue
            for share in WARN_AT:
                if used < cap * share <= used + micro_inr:
                    log.warning("spend passed %d%% of the %s cap", share * 100, name)
        id = new_id()
        conn.execute(
            "INSERT INTO ai_spend(id, feature, user_id, world_id, micro_inr, state, created_at)"
            " VALUES (?, ?, ?, ?, ?, 'held', ?)",
            (id, booked, user_id, world_id, micro_inr, clock.iso(now)),
        )
    return id


def hold(feature: str, micro_inr: int, ctx) -> str | None:
    """An id to settle later, or None when refused."""
    if _stopped():
        return None
    if feature not in CAPS:
        log.error("spend refused: unknown feature %s", feature)
        return None
    try:
        return _hold(feature, micro_inr, ctx.user_id, ctx.world_id)
    except sqlite3.OperationalError as error:
        if "no such table" not in str(error):
            raise
        db.init()  # used before the app has started, as tools and tests do
        return _hold(feature, micro_inr, ctx.user_id, ctx.world_id)


def settle(id: str, micro_inr: int) -> None:
    """Set the real cost; 0 releases the hold."""
    state = "final" if micro_inr > 0 else "released"
    with db.write() as conn:
        conn.execute(
            "UPDATE ai_spend SET micro_inr = ?, state = ? WHERE id = ?",
            (max(micro_inr, 0), state, id),
        )

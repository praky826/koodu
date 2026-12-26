"""One pass a tick: queue what is due, send what may go, forget what must not stay.

All of it happens in `plan`, so that the 4 pm nudge leaves in the tick that made it and
competes with whatever else is waiting. The keys of CONTRACTS 8 are the push_item
`dedupe` values, which make each nudge happen once, whatever restarts.
"""

from __future__ import annotations

import secrets
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from koodu import clock, notify_queue
from koodu.db import Conn
from koodu.features.notify import delivery
from koodu.features.notify import prefs as settings_of
from koodu.features.notify.send import send_all
from koodu.scheduler import Job

FOUR = (time(16), time(16, 30))
ELEVEN = (time(11), time(12))
SUNDAY = 6
WEEK = timedelta(days=7)
KEEP = timedelta(days=30)
KEEP_CHAI = timedelta(days=90)  # backing off looks back over the unopened ones


def _within(local: datetime, window: tuple[time, time]) -> bool:
    return window[0] <= local.time() <= window[1]


def _chai_dates(conn: Conn, user_id: str, zone: ZoneInfo) -> tuple[int, list]:
    """(nudges sent since one was last opened, the dates of this week's)."""
    opened = conn.execute(
        "SELECT max(opened_at) AS at FROM push_item WHERE user_id = ? AND kind = 'chai'",
        (user_id,),
    ).fetchone()["at"]
    sent = [
        row["sent_at"]
        for row in conn.execute(
            "SELECT sent_at FROM push_item WHERE user_id = ? AND kind = 'chai'"
            " AND state = 'sent' AND opened_at IS NULL",
            (user_id,),
        )
    ]
    unopened = sum(1 for at in sent if opened is None or at > opened)
    return unopened, [delivery.local_date(at, zone) for at in sent]


def _chai_due(conn: Conn, user_id: str, zone: ZoneInfo, today) -> bool:
    """Rule 8: daily, then two a week after 5 unopened in a row, one after 10."""
    unopened, dates = _chai_dates(conn, user_id, zone)
    if unopened < 5:
        return True
    week = [d for d in dates if today - d < WEEK]
    if unopened >= 10:
        return not week
    return len(week) < 2 and all((today - d).days >= 3 for d in week)


def _groups(conn: Conn, user_id: str) -> list:
    return conn.execute(
        "SELECT g.id, g.name FROM member m JOIN grp g ON g.id = m.group_id"
        " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0",
        (user_id,),
    ).fetchall()


def _spark_due(conn: Conn, user_id: str, zone: ZoneInfo, now: datetime, chai: bool) -> bool:
    """Rule 7: at most twice a week, and only on a day with nothing else to say."""
    today = now.astimezone(zone).date()
    if chai and _chai_due(conn, user_id, zone, today):
        return False
    recent = conn.execute(
        "SELECT kind, state, created_at, sent_at, send_after FROM push_item"
        " WHERE user_id = ? AND created_at >= ?",
        (user_id, clock.iso(now - WEEK)),
    ).fetchall()
    sparks = 0
    for item in recent:
        stamp = item["sent_at"] or (item["send_after"] if item["state"] == "queued" else None)
        if item["kind"] == "spark":
            sent = item["state"] == "sent"
            sparks += sent and today - delivery.local_date(item["sent_at"], zone) < WEEK
        elif stamp and delivery.local_date(stamp, zone) == today:
            return False
    return sparks < 2


def nudge(conn: Conn, now: datetime) -> None:
    """Queue the 4 pm chai, Sunday's question and the odd task idea (real world only)."""
    people = conn.execute(
        "SELECT id, tz FROM app_user WHERE world_id IS NULL AND EXISTS (SELECT 1 FROM push_sub s"
        " WHERE s.user_id = app_user.id AND s.dead_at IS NULL)"
    ).fetchall()
    for user in people:
        zone = ZoneInfo(user["tz"])
        local = now.astimezone(zone)
        four, eleven = _within(local, FOUR), _within(local, ELEVEN)
        if not (four or eleven):
            continue
        groups = _groups(conn, user["id"])
        if not groups:
            continue
        prefs = settings_of.load(conn, user["id"])
        today = local.date()
        if four and prefs["chai"] and _chai_due(conn, user["id"], zone, today):
            notify_queue.push(conn, "chai", [user["id"]], dedupe=f"chai:{today}")
        if not eleven:
            continue
        if prefs["question"] and today.weekday() == SUNDAY:
            notify_queue.push(conn, "question", [user["id"]], dedupe=f"q:{today}")
        if prefs["spark"] and _spark_due(conn, user["id"], zone, now, prefs["chai"]):
            group = secrets.choice(groups)
            notify_queue.push(
                conn,
                "spark",
                [user["id"]],
                group["id"],
                vars={"group": group["name"]},
                dedupe=f"spark:{today}",
            )


def forget_calls(conn: Conn, now: datetime) -> None:
    """A call's rows go to everyone but the caller, so once the ring has run out they are
    deleted: nothing about who rang stays (R13). Variant order is kept in push_pref."""
    conn.execute("PRAGMA secure_delete = ON")  # wipe the bytes, not just the index
    conn.execute(
        "DELETE FROM push_item WHERE kind = 'call' AND created_at <= ? AND user_id IN"
        " (SELECT id FROM app_user WHERE world_id IS ?)",
        (clock.iso(now - delivery.CALL_LIFE), conn.world_id),
    )


def forget_old(conn: Conn, now: datetime) -> None:
    for chai, keep in ((True, KEEP_CHAI), (False, KEEP)):
        conn.execute(
            "DELETE FROM push_item WHERE (kind = 'chai') = ? AND created_at < ? AND user_id IN"
            " (SELECT id FROM app_user WHERE world_id IS ?)",
            (chai, clock.iso(now - keep), conn.world_id),
        )


def plan(conn: Conn, now: datetime):
    with conn.tx():
        forget_calls(conn, now)
        if conn.world_id is None:
            nudge(conn, now)
        messages = delivery.claim(conn, conn.world_id)
    send_all(messages)
    local = now.astimezone(ZoneInfo("Asia/Kolkata"))
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:notify:{conn.world_id or ''}:{local.date()}", due, {})]


def run(conn: Conn, payload: dict) -> None:
    with conn.tx():
        forget_old(conn, clock.now(conn.world_id))


jobs = [Job("notify", plan, run)]

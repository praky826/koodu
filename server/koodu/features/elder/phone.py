"""The real phone call (CONTRACTS 7 and 8): who is due, one POST, the webhook, and the
lookup when no webhook came.

Real numbers only, and only those allowed. A sandbox is never dialled. The POST is
never sent twice: these jobs do not retry, and a call row exists before it is made.
"""

from __future__ import annotations

import asyncio
import hashlib
import hmac
import json
import logging
import math
import secrets
import sqlite3
from datetime import datetime, time, timedelta

from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool

from koodu import ai, clock, config, db, i18n
from koodu.ai import spend
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.elder import news, sarvam, starters, store
from koodu.features.elder.outcome import Outcome, apply_outcome, cost, keep_hold
from koodu.ids import new_id
from koodu.languages import LANGUAGES
from koodu.scheduler import Job

log = logging.getLogger("koodu.elder")
router = APIRouter()

LONGEST_S = 240  # the agent's own limit (content/elder-agent.md)
CRASHED_AFTER = timedelta(minutes=5)
FIRST_LOOK = timedelta(minutes=30)
BETWEEN_LOOKS = timedelta(minutes=10)
LOOKS = 3
HEARD_S = 45
KEEP = timedelta(days=7)


def _phones_on() -> bool:
    return config.settings().voice_mode == "phone"


def _allowed(elder) -> str | None:
    """The number, if it may be dialled."""
    if not elder["phone_enc"]:
        return None
    phone = store.decrypt(elder["phone_enc"])
    s = config.settings()
    listed = {store.number(n) for n in s.elder_dial_allowlist}
    return phone if s.elder_dial_public or phone in listed else None


def _wants_calls(elder) -> bool:
    consent = elder["consent"]
    if consent == "yes":
        return True
    return consent in ("pending", "app") and elder["consent_tries"] < store.CONSENT_DATES


def _in_hours(local: datetime, start: time) -> bool:
    return start <= local.time() <= store.LAST_AT


# --- which calls are due ----------------------------------------------------------------


def _sweep(conn: Conn, now: datetime) -> None:
    """A call still `created` after five minutes crashed before dialling."""
    stale = conn.execute(
        "SELECT id FROM elder_call WHERE mode = 'phone' AND state = 'created' AND placed_at < ?",
        (clock.iso(now - CRASHED_AFTER),),
    ).fetchall()
    for call in stale:
        apply_outcome(call["id"], Outcome(), failed=True)


def plan_calls(conn: Conn, now: datetime):
    if conn.world_id is not None:  # a sandbox never dials
        return []
    _sweep(conn, now)
    if not _phones_on():
        return []
    planned = []
    elders = conn.execute(
        "SELECT e.*, g.tz, g.world_id FROM elder e JOIN grp g ON g.id = e.group_id"
        " WHERE g.world_id IS NULL AND e.phone_enc IS NOT NULL"
    ).fetchall()
    for elder in elders:
        if elder["consent"] not in ("pending", "app", "yes") or not _allowed(elder):
            continue
        local = store.local(elder, now)
        today = local.date().isoformat()
        payload = {"elder_id": elder["id"], "date": today}
        due = time(store.hour(conn, elder["id"]))
        if _wants_calls(elder) and _in_hours(local, due) and elder["next_due"] <= today:
            planned.append((f"elder:{elder['id']}:{today}:1", now, payload | {"try": 1}))
        first = conn.execute(
            "SELECT * FROM elder_call WHERE elder_id = ? AND due_on = ? AND try = 1",
            (elder["id"], today),
        ).fetchone()
        again = store.retry_at(elder, first) if first and first["mode"] == "phone" else None
        if again:
            planned.append((f"elder:{elder['id']}:{today}:2", again, payload | {"try": 2}))
    return planned


# --- one call ---------------------------------------------------------------------------


def _prepare(conn: Conn, elder_id: str, date: str, attempt: int):
    """The call row, made in one transaction before anything leaves the machine."""
    with conn.tx():
        elder = conn.execute("SELECT * FROM elder WHERE id = ?", (elder_id,)).fetchone()
        if elder is None or elder["consent"] not in ("pending", "app", "yes"):
            return None
        group = conn.execute("SELECT * FROM grp WHERE id = ?", (elder["group_id"],)).fetchone()
        now = clock.now(group["world_id"])
        local = store.local(group, now)
        # A second try follows the first by 45 minutes, whatever the hour is set to now.
        start = time(store.hour(conn, elder_id)) if attempt == 1 else time.min
        if group["world_id"] or not _allowed(elder) or not _in_hours(local, start):
            return None
        if local.date().isoformat() != date:
            return None
        if attempt == 1 and not (_wants_calls(elder) and elder["next_due"] <= date):
            return None
        kind = "news" if elder["consent"] == "yes" else "consent"
        found = news.collect(conn, group["id"], elder["news_cursor"])
        later = (local.date() + timedelta(days=2)).isoformat()
        if kind == "news" and not found:
            if attempt == 1:
                conn.execute("UPDATE elder SET next_due = ? WHERE id = ?", (later, elder_id))
            return None
        call_id = new_id()
        made = conn.execute(
            "INSERT OR IGNORE INTO elder_call"
            "(id, elder_id, kind, due_on, try, mode, upto_event, placed_at)"
            " VALUES (?, ?, ?, ?, ?, 'phone', ?, ?)",
            (call_id, elder_id, kind, date, attempt, found.upto, clock.iso(now)),
        ).rowcount
        if attempt == 1:  # a second try is the same date: counted once
            conn.execute(
                "UPDATE elder SET next_due = ?, consent_tries = consent_tries + ? WHERE id = ?",
                (later, int(made and kind == "consent"), elder_id),
            )
        if not made:
            return None
        adder = conn.execute(
            "SELECT name, handle FROM app_user WHERE id = ?", (elder["added_by"],)
        ).fetchone()
    values = {
        "elder": elder["name"],
        "adder": (adder["name"] or adder["handle"]) if adder else group["name"],
        "group": group["name"],
    }
    return call_id, kind, elder, found, values


def _start_dialling(conn: Conn, call_id: str, secret: str) -> str | None:
    """Mark it `dialing`, unless the elder said stop while the news was being written."""
    with conn.tx():
        elder = conn.execute(
            "SELECT e.* FROM elder e JOIN elder_call c ON c.elder_id = e.id"
            " WHERE c.id = ? AND e.consent IN ('pending', 'app', 'yes')",
            (call_id,),
        ).fetchone()
        phone = _allowed(elder) if elder else None
        if not phone:
            return None
        marked = conn.execute(
            "UPDATE elder_call SET state = 'dialing', hook_hash = ?, placed_at = ?"
            " WHERE id = ? AND state = 'created'",
            (_hash(secret), clock.iso(clock.now()), call_id),
        ).rowcount
    return phone if marked else None


def _hash(secret: str) -> str:
    return hashlib.sha256(secret.encode()).hexdigest()


async def run_call(conn: Conn, payload: dict) -> None:
    if not _phones_on():
        return
    prepared = _prepare(conn, payload["elder_id"], payload["date"], payload["try"])
    if prepared is None:
        return
    call_id, kind, elder, found, values = prepared
    lang = elder["lang"]
    ctx = ai.Ctx("elder")
    told, starter = await asyncio.gather(
        news.script(found, lang, ctx), starters.for_news(found, elder["group_id"], lang, ctx)
    )
    if starter:  # read after the news; "anything to tell them?" follows and takes the answer
        told = f"{told} {starters.spoken(starter, lang)}"
        with conn.tx():
            starters.said(conn, starter)
    lines = {
        key: i18n.text(lang, f"elder.{key}", values)
        for key in ("consent_no", "ask_message", "ask_call", "ask_time", "bye", f"greet_{kind}")
    }
    hold = spend.hold("agent", cost(LONGEST_S), ai.Ctx("agent"))
    if hold is None:
        log.error("ALERT agent budget")
        apply_outcome(call_id, Outcome(), failed=True)
        return
    with conn.tx():
        keep_hold(conn, call_id, hold, None)
    secret = secrets.token_urlsafe(16)  # 128 bits, stored only as its hash
    phone = _start_dialling(conn, call_id, secret)
    if phone is None:
        apply_outcome(call_id, Outcome(), failed=True)
        return
    variables = {
        "call_kind": kind,
        "elder_name": elder["name"],
        "news": told,
        "line_consent_no": lines["consent_no"],
        "line_ask_message": lines["ask_message"],
        "line_ask_call": lines["ask_call"],
        "line_ask_time": lines["ask_time"],
        "line_bye": lines["bye"],
    }
    hook = f"{config.settings().origin}/api/hooks/elder/{call_id}/{secret}"
    try:
        attempt_id = await sarvam.dial(
            phone, variables, lines[f"greet_{kind}"], LANGUAGES[lang].english_name, hook
        )
    except sarvam.NotPlaced:
        apply_outcome(call_id, Outcome(), failed=True)
        return
    if attempt_id is None:  # it may be ringing: the webhook or the lookup will say
        return
    with conn.tx():
        # The webhook can have arrived while we waited: a final state stays.
        conn.execute(
            "UPDATE OR IGNORE elder_call SET attempt_id = COALESCE(attempt_id, ?),"
            " state = CASE state WHEN 'dialing' THEN 'placed' ELSE state END WHERE id = ?",
            (attempt_id, call_id),
        )


# --- the webhook ------------------------------------------------------------------------


def _seconds(value) -> float:
    ok = isinstance(value, int | float) and math.isfinite(value)
    return max(value, 0) if ok else 0


def _from_payload(body: dict) -> Outcome:
    said = body.get("final_agent_variables")
    said = said if isinstance(said, dict) else {}

    def yes(name: str) -> bool:
        return str(said.get(name)).strip().lower() == "yes"

    message = said.get("message")
    when = said.get("call_time")
    return Outcome(
        connected=True,
        consent_given=yes("consent_given"),
        heard_news=yes("heard_news"),
        message=message if isinstance(message, str) else "",
        message_confirmed=yes("message_confirmed"),
        wants_call=yes("wants_call"),
        call_time=when if isinstance(when, str) else "",
        stop=yes("stop"),
        duration_s=_seconds(body.get("duration")),
    )


def _receive(call_id: str, secret: str, raw: bytes) -> None:
    """The transcript in the payload is read past and dropped."""
    with db.write() as conn:
        call = conn.execute(
            "SELECT * FROM elder_call WHERE id = ? AND mode = 'phone'", (call_id,)
        ).fetchone()
        if call is None or not call["hook_hash"]:
            raise ApiError(404)
        if not hmac.compare_digest(call["hook_hash"], _hash(secret)):
            raise ApiError(404)
        try:
            body = json.loads(raw)
            attempt_id, status = body["attempt_id"], body["status"]
        except (ValueError, KeyError, TypeError):
            raise ApiError(400) from None
        if not isinstance(attempt_id, str) or not attempt_id:
            raise ApiError(400)
        if call["attempt_id"] and call["attempt_id"] != attempt_id:
            raise ApiError(404)
        if status not in ("connected", "no_answer", "busy", "failed"):
            raise ApiError(400)
        try:
            conn.execute("UPDATE elder_call SET attempt_id = ? WHERE id = ?", (attempt_id, call_id))
        except sqlite3.IntegrityError:  # another call's attempt
            raise ApiError(404) from None
        outcome = _from_payload(body) if status == "connected" else Outcome()
        apply_outcome(call_id, outcome, failed=status == "failed")


@router.post("/hooks/elder/{call_id}/{secret}")
async def webhook(call_id: str, secret: str, request: Request):
    await run_in_threadpool(_receive, call_id, secret, await request.body())
    return {"ok": True}


# --- no webhook -------------------------------------------------------------------------


def plan_looks(conn: Conn, now: datetime):
    if conn.world_id is not None or not _phones_on():
        return []
    calls = conn.execute(
        "SELECT id, placed_at FROM elder_call"
        " WHERE mode = 'phone' AND state IN ('dialing', 'placed') AND placed_at <= ?",
        (clock.iso(now - FIRST_LOOK),),
    ).fetchall()
    planned = []
    for call in calls:
        looks = conn.execute(
            "SELECT state, run_at FROM job WHERE key LIKE ? ORDER BY key",
            (f"eldercheck:{call['id']}:%",),
        ).fetchall()
        n = len(looks)
        if n >= LOOKS or (looks and looks[-1]["state"] in ("pending", "running")):
            continue
        at = clock.parse(call["placed_at"]) + FIRST_LOOK + n * BETWEEN_LOOKS
        if looks:
            at = max(at, clock.parse(looks[-1]["run_at"]) + BETWEEN_LOOKS)
        if at <= now:
            planned.append((f"eldercheck:{call['id']}:{n}", at, {"call_id": call["id"], "n": n}))
    return planned


def _match(conn: Conn, call, phone: str | None, items: list[dict]) -> dict | None:
    """Our attempt by its id, or by number and time when we never got an id."""
    if call["attempt_id"]:
        return next((i for i in items if i.get("attempt_id") == call["attempt_id"]), None)
    if not phone:
        return None
    placed = clock.parse(call["placed_at"])
    taken = {
        row["attempt_id"]
        for row in conn.execute("SELECT attempt_id FROM elder_call WHERE attempt_id IS NOT NULL")
    }
    for item in items:
        if item.get("user_contact") != phone or item.get("attempt_id") in taken:
            continue
        try:
            at = clock.parse(item["attempted_at"])  # UTC, with or without an offset
        except (KeyError, TypeError, ValueError):
            continue
        if placed - timedelta(minutes=2) <= at <= placed + timedelta(minutes=10):
            return item
    return None


async def run_look(conn: Conn, payload: dict) -> None:
    call_id, n = payload["call_id"], payload["n"]
    with conn.tx():  # the next look is ten minutes after this one really happened
        conn.execute(
            "UPDATE job SET run_at = ? WHERE key = ?",
            (clock.iso(clock.now()), f"eldercheck:{call_id}:{n}"),
        )
    call = conn.execute("SELECT * FROM elder_call WHERE id = ?", (call_id,)).fetchone()
    if call is None or call["state"] not in ("dialing", "placed"):
        return
    elder = conn.execute("SELECT * FROM elder WHERE id = ?", (call["elder_id"],)).fetchone()
    phone = store.decrypt(elder["phone_enc"]) if elder["phone_enc"] else None
    placed = clock.parse(call["placed_at"])
    items = await sarvam.attempts(
        clock.iso(placed - timedelta(minutes=10)), clock.iso(placed + timedelta(hours=1))
    )
    found = _match(conn, call, phone, items or [])
    status = found.get("connectivity_status") if found else None
    if status == "connected":
        seconds = _seconds(found.get("duration_in_seconds"))
        variables = found.get("agent_variables")
        stop = isinstance(variables, dict) and str(variables.get("stop")).lower() == "yes"
        outcome = Outcome(
            connected=True, heard_news=seconds > HEARD_S, stop=stop, duration_s=seconds
        )
        apply_outcome(call_id, outcome, consent_known=False)
    elif status in ("no_answer", "busy", "failed"):
        apply_outcome(call_id, Outcome(), failed=status == "failed")
    elif n == LOOKS - 1:
        with conn.tx():
            conn.execute(
                "UPDATE elder_call SET state = 'unknown', final_at = ?"
                " WHERE id = ? AND state IN ('dialing', 'placed')",
                (clock.iso(clock.now()), call_id),
            )


# --- old calls --------------------------------------------------------------------------


def plan_clean(conn: Conn, now: datetime):
    if conn.world_id is not None:  # one pass covers every world
        return []
    local = store.local({"tz": "Asia/Kolkata"}, now)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:elder:{local.date()}", due, {})]


def run_clean(conn: Conn, payload: dict) -> None:
    """Final calls go after 7 days, and plays that were never finished."""
    old = clock.iso(clock.now() - KEEP)
    with conn.tx():
        conn.execute(
            "DELETE FROM elder_call WHERE (state IN ('done', 'no_answer', 'failed', 'unknown')"
            " AND final_at < ?) OR (due_on IS NULL AND state = 'created' AND placed_at < ?)",
            (old, old),
        )
        conn.execute(
            "DELETE FROM job WHERE kind IN ('elder', 'elder_check', 'elder_hold', 'clean_elder')"
            " AND state IN ('done', 'failed') AND run_at < ?",
            (old,),
        )


jobs = [
    Job("elder", plan_calls, run_call, retry=False),
    Job("elder_check", plan_looks, run_look, retry=False),
    Job("clean_elder", plan_clean, run_clean),
]

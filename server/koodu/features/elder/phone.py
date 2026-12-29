"""The real phone call (CONTRACTS 7 and 8): who is due, one POST, the webhook, and the
lookup when no webhook came.

Real numbers only, and only those allowed. A sandbox is never dialled. The POST is
never sent twice: these jobs do not retry, and a call row exists before it is made.
"""

from __future__ import annotations

import hashlib
import hmac
import json
import logging
import math
import secrets
import sqlite3
from dataclasses import dataclass
from datetime import datetime, time, timedelta

from cryptography.fernet import InvalidToken
from fastapi import APIRouter, Request
from starlette.concurrency import run_in_threadpool

from koodu import ai, clock, config, db, i18n, limits
from koodu.ai import spend
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.elder import news, sarvam, store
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
BETWEEN_RINGS = timedelta(minutes=5)  # longer than a whole call, ringing included
PEEK_EVERY = timedelta(seconds=10)  # asking Sarvam while someone waits for the outcome
GIVE_UP = timedelta(minutes=7)  # ringing, the longest call and Sarvam's 60-second cache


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


def rings(elder, group) -> bool:
    """May the button on their page ring their real phone? A listed number, or any number when
    ELDER_DIAL_PUBLIC=1. It stays when there is no
    news and after three unanswered dates; only their own no or stop takes it away."""
    if not _phones_on() or group["world_id"] or not elder["phone_enc"]:
        return False
    if elder["consent"] in ("no", "stopped"):
        return False
    try:
        return _allowed(elder) is not None
    except InvalidToken:  # a row this server's key did not write
        return False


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
        if attempt == 2 and _rung_on(conn, group, elder_id, date):
            return None
        kind = _kind(elder)
        found = news.collect(conn, group["id"], elder["news_cursor"])
        later = _two_days_on(local)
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
        return call_id, kind, elder, found, _names(conn, elder, group)


def _kind(elder) -> str:
    """News only after a yes said on the phone; a yes in the app permits no phone call."""
    return "news" if elder["consent"] == "yes" else "consent"


def _two_days_on(local: datetime) -> str:
    return (local.date() + timedelta(days=2)).isoformat()


def _names(conn: Conn, elder, group) -> dict:
    adder = conn.execute(
        "SELECT name, handle FROM app_user WHERE id = ?", (elder["added_by"],)
    ).fetchone()
    return {
        "elder": elder["name"],
        "adder": (adder["name"] or adder["handle"]) if adder else group["name"],
        "group": group["name"],
    }


def _rung_on(conn: Conn, group, elder_id: str, date: str) -> bool:
    """Did the button ring them after the first try of this date? Then the second is not
    needed. An earlier ring had nothing new to tell, or there would be no first try."""
    rung = conn.execute(
        "SELECT placed_at FROM elder_call"
        " WHERE elder_id = ? AND mode = 'phone' AND due_on IS NULL"
        " AND NOT (state = 'failed' AND attempt_id IS NULL)"
        " AND placed_at > (SELECT placed_at FROM elder_call"
        " WHERE elder_id = ? AND due_on = ? AND try = 1)",
        (elder_id, elder_id, date),
    ).fetchall()
    return any(
        store.local(group, clock.parse(call["placed_at"])).date().isoformat() == date
        for call in rung
    )


def _prepare_ring(conn: Conn, elder_id: str):
    """As _prepare, for the button: at any hour, and with or without news."""
    with conn.tx():
        elder = conn.execute("SELECT * FROM elder WHERE id = ?", (elder_id,)).fetchone()
        if elder is None:
            raise ApiError(404)
        group = conn.execute("SELECT * FROM grp WHERE id = ?", (elder["group_id"],)).fetchone()
        if not rings(elder, group):
            raise ApiError(409, "elder.off")
        kind = _kind(elder)
        now = clock.now()
        # Whatever became of the last call, so that asking again never tells how it went.
        # One that never left this server does not count.
        recent = conn.execute(
            "SELECT 1 FROM elder_call WHERE elder_id = ? AND mode = 'phone' AND placed_at > ?"
            " AND NOT (state = 'failed' AND attempt_id IS NULL)",
            (elder_id, clock.iso(now - BETWEEN_RINGS)),
        ).fetchone()
        if recent:
            raise ApiError(409, "ui.ajji.just_called")
        try:
            limits.take(conn, "elder_ring", elder_id)
        except ApiError:
            raise ApiError(429, "ui.ajji.rung_enough") from None
        found = news.collect(conn, group["id"], elder["news_cursor"])
        call_id = new_id()
        # No started_by: nobody's phone is used, and no row says who pressed it.
        conn.execute(
            "INSERT INTO elder_call(id, elder_id, kind, mode, upto_event, placed_at)"
            " VALUES (?, ?, ?, 'phone', ?, ?)",
            (call_id, elder_id, kind, found.upto, clock.iso(now)),
        )
        if found or kind == "consent":  # a hello does not put off the next news call
            conn.execute(
                "UPDATE elder SET next_due = max(next_due, ?) WHERE id = ?",
                (_two_days_on(store.local(group, now)), elder_id),
            )
        return call_id, kind, elder, found, _names(conn, elder, group)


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
    if prepared is not None:
        await _place(conn, prepared)


async def ring(elder_id: str) -> str:
    """The button: ring them now. The call's id. Whether there was news is not told: it may
    come from someone the person pressing has blocked."""
    with db.read() as conn:  # not a transaction
        prepared = _prepare_ring(conn, elder_id)
        refused = await _place(conn, prepared)
    if refused:
        raise ApiError(503, refused)
    return prepared[0]


async def _place(conn: Conn, prepared) -> str | None:
    """One POST. None, or the words to show when the call certainly never left."""
    call_id, kind, elder, found, values = prepared
    lang = elder["lang"]
    greeting = f"greet_{kind}"
    if not found:  # the first call, which asks, and the button need no news
        if kind == "news":
            greeting = "greet_hello"
        told = i18n.text(lang, "elder.no_news", values)
    else:
        told = await news.script(found, lang, ai.Ctx("elder"))
    lines = {
        key: i18n.text(lang, f"elder.{key}", values)
        for key in ("consent_no", "ask_message", "ask_call", "ask_time", "bye", greeting)
    }
    hold = spend.hold("agent", cost(LONGEST_S), ai.Ctx("agent"))
    if hold is None:
        log.error("ALERT agent budget")
        apply_outcome(call_id, Outcome(), failed=True)
        return "ui.ajji.no_budget"
    with conn.tx():
        keep_hold(conn, call_id, hold, None)
    secret = secrets.token_urlsafe(16)  # 128 bits, stored only as its hash
    phone = _start_dialling(conn, call_id, secret)
    if phone is None:
        apply_outcome(call_id, Outcome(), failed=True)
        return "elder.off"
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
    s = config.settings()
    # Sarvam cannot reach a laptop (the pretended one in the tests can): then the lookup
    # after 30 minutes says what became of the call.
    hook = f"{s.origin}/api/hooks/elder/{call_id}/{secret}" if s.hosted or s.test else None
    try:
        attempt_id = await sarvam.dial(
            phone, variables, lines[greeting], LANGUAGES[lang].english_name, hook
        )
    except sarvam.NotPlaced:
        apply_outcome(call_id, Outcome(), failed=True)
        return "ui.ajji.not_placed"
    if attempt_id is None:  # it may be ringing: the webhook or the lookup will say
        return None
    with conn.tx():
        # The webhook can have arrived while we waited: a final state stays.
        conn.execute(
            "UPDATE OR IGNORE elder_call SET attempt_id = COALESCE(attempt_id, ?),"
            " state = CASE state WHEN 'dialing' THEN 'placed' ELSE state END WHERE id = ?",
            (attempt_id, call_id),
        )
    return None


# --- what the person who rang them sees -------------------------------------------------


@dataclass
class Rung:
    call_id: str
    at: datetime
    state: str | None = None  # what became of it, once known
    looked: datetime | None = None


# (person, group) -> their latest ring. In memory only (one server process): no row says
# who pressed the button, and a restart forgets it.
_rung: dict[tuple[str, str], Rung] = {}

# Sarvam's words for an attempt. It has none for "declined".
SHOWN = {"connected": "received", "no_answer": "no_answer", "busy": "busy", "failed": "failed"}


def remember_ring(user_id: str, group_id: str, call_id: str) -> None:
    now = clock.now()
    for key in [k for k, r in _rung.items() if now - r.at > timedelta(hours=1)]:
        del _rung[key]
    _rung[user_id, group_id] = Rung(call_id, now)


def _told(call_id: str, status: str) -> None:
    """The webhook came first. The call's row does not keep busy apart from no answer."""
    for rung in list(_rung.values()):
        if rung.call_id == call_id and rung.state is None:
            rung.state = SHOWN[status]


async def ring_state(user_id: str, group_id: str) -> str:
    """calling | received | voicemail | no_answer | busy | failed | unknown, for the person
    who rang. It only reads: settling the call stays with the webhook and the late look,
    since an attempt may be listed as connected while they are still talking."""
    rung = _rung.get((user_id, group_id))
    if rung is None:
        raise ApiError(404)
    if rung.state:
        return rung.state
    with db.read() as conn:
        call = conn.execute(
            "SELECT c.*, e.phone_enc FROM elder_call c JOIN elder e ON e.id = c.elder_id"
            " WHERE c.id = ?",
            (rung.call_id,),
        ).fetchone()
    if call is None:
        raise ApiError(404)
    settled = {"done": "received", "no_answer": "no_answer", "failed": "failed"}
    if call["state"] in settled:
        rung.state = settled[call["state"]]
        return rung.state
    now = clock.now()
    if rung.looked is None or now - rung.looked >= PEEK_EVERY:
        rung.looked = now
        placed = clock.parse(call["placed_at"])
        phone = store.decrypt(call["phone_enc"]) if call["phone_enc"] else None
        items = await sarvam.attempts(
            clock.iso(placed - timedelta(minutes=10)), clock.iso(now + timedelta(minutes=10))
        )
        with db.read() as conn:
            found = _match(conn, call, phone, items or []) or {}
        shown = SHOWN.get(found.get("connectivity_status"))
        if shown == "received" and found.get("ended_by") == "VOICEMAIL":
            shown = "voicemail"
        rung.state = rung.state or shown  # the webhook may have come while we asked
    return rung.state or ("unknown" if now - rung.at > GIVE_UP else "calling")


# --- the webhook ------------------------------------------------------------------------


def _seconds(value) -> float:
    ok = isinstance(value, int | float) and math.isfinite(value)
    return max(value, 0) if ok else 0


def _from_payload(body: dict) -> Outcome:
    said = body.get("final_agent_variables")
    said = said if isinstance(said, dict) else {}

    def word(name: str) -> str:
        return str(said.get(name)).strip().lower()

    def yes(name: str) -> bool:
        return word(name) == "yes"

    message = said.get("message")
    when = said.get("call_time")
    return Outcome(
        connected=True,
        consent_given=yes("consent_given"),
        consent_refused=word("consent_given") == "no",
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
    _told(call_id, status)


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
        # "Your agent's variables and their final values at the end of the call": so a clear
        # yes or no counts here too. Without one, consent is left as it was.
        said = _from_payload({"final_agent_variables": found.get("agent_variables")})
        outcome = Outcome(
            connected=True,
            consent_given=said.consent_given,
            consent_refused=said.consent_refused,
            heard_news=seconds > HEARD_S,
            stop=said.stop,
            duration_s=seconds,
        )
        known = said.consent_given or said.consent_refused
        apply_outcome(call_id, outcome, consent_known=known)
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

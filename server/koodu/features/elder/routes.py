"""HTTP routes (CONTRACTS 2, T11 rows).

No answer says how a call went: not the state, the tries, busy or how long it took. The one
exception is GET /elder/ring, for the person who rang them from the app, about that call.
"""

from __future__ import annotations

import logging
from datetime import time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, StrictBool, ValidationError
from starlette.concurrency import run_in_threadpool

from koodu import ai, clock, config, db, i18n, policy, stream, words
from koodu.ai import spend
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.elder import news, phone, sarvam, store, talk, transcript, visit
from koodu.features.elder.outcome import (
    MESSAGE_MAX,
    TIME_MAX,
    Outcome,
    apply_outcome,
    cost,
    keep_hold,
    settle_hold,
)
from koodu.ids import new_id
from koodu.languages import LANGUAGES

log = logging.getLogger("koodu.elder")
router = APIRouter()

NAME_MAX = 40
MAX_CLIP = 2 * 1024 * 1024  # a minute of 16 kHz speech
NEWS_BEFORE = timedelta(days=2)
START_WITHIN = timedelta(minutes=10)
# The browser's SDK builds this path from made-up ids; the real ones stay here.
SIGNED_PATH = "orgs/koodu/workspaces/koodu/apps/koodu/url"


class NewElder(BaseModel):
    name: str = Field(max_length=NAME_MAX)
    phone: str = Field(max_length=20)
    lang: str = Field(max_length=8)
    asked: StrictBool
    hour: Literal[10, 19] | None = None


class Time(BaseModel):
    hour: Literal[10, 19]


def _elder(conn: Conn, group_id: str):
    return conn.execute("SELECT * FROM elder WHERE group_id = ?", (group_id,)).fetchone()


def _card(conn: Conn, user: User, group) -> dict:
    mode = config.settings().voice_mode
    if group["world_id"]:  # a sandbox rings nobody, whatever the site does
        mode = "models" if config.settings().sarvam_mode == "live" else "fake"
    elder = _elder(conn, group["id"])
    if elder is None:
        return {
            "name": "",
            "lang": "",
            "status": "none",
            "news_ready": False,
            "wants_call": False,
            "mode": mode,
            "hour": store.CALL_AT.hour,
        }
    state = store.status(conn, elder, group)
    hidden = policy.hidden(conn, user.id)
    rings = phone.rings(elder, group)
    ready = state != "off" and (
        elder["consent"] == "pending"
        or (rings and elder["consent"] != "yes")  # a phone call that asks needs no news
        or bool(news.collect(conn, group["id"], elder["news_cursor"], hidden))
    )
    card = {
        "name": elder["name"],
        "lang": elder["lang"],
        "status": state,
        "news_ready": ready,
        "wants_call": state != "off" and store.wants_call(conn, elder),
        "mode": mode,
        "hour": store.hour(conn, elder["id"]),
    }
    if rings:
        card["rings"] = True
    masked = store.masked(elder["phone_enc"]) if elder["added_by"] == user.id else None
    if masked:
        card["phone_masked"] = masked
    said = store.call_time(conn, elder["id"]) if card["wants_call"] else None
    if said:
        card["call_time"] = said
    return card


@router.get("/groups/{g}/elder")
def card(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        return _card(conn, user, group)


@router.post("/groups/{g}/elder")
def add(g: str, body: NewElder, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        name = " ".join(body.name.split())
        number = store.number(body.phone)
        language = LANGUAGES.get(body.lang)
        if not (name and number and language and language.call and body.asked):
            raise ApiError(400)
        taken = conn.execute(
            "SELECT 1 FROM elder WHERE group_id = ? OR phone_hash = ?",
            (g, store.phone_hash(number)),
        ).fetchone()
        if taken:
            raise ApiError(409)
        now = clock.now(group["world_id"])
        local = store.local(group, now)
        at = time(body.hour) if body.hour else store.CALL_AT
        due = local.date() + timedelta(days=0 if local.time() < at else 1)
        cursor = conn.execute(
            "SELECT COALESCE(MAX(id), 0) FROM event WHERE group_id = ? AND created_at < ?",
            (g, clock.iso(now - NEWS_BEFORE)),
        ).fetchone()[0]
        elder_id = new_id()
        conn.execute(
            "INSERT INTO elder(id, group_id, name, phone_enc, phone_hash, lang, added_by,"
            " next_due, news_cursor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                elder_id,
                g,
                name,
                store.encrypt(number),
                store.phone_hash(number),
                body.lang,
                user.id,
                due.isoformat(),
                cursor,
                clock.iso(now),
            ),
        )
        if body.hour:
            store.set_hour(conn, elder_id, body.hour)
        stream.hint(policy.active_members(conn, g), "elder", g)
        saved = _card(conn, user, group)
    # The page then presses the button for them (play), so that every limit on it applies and
    # what is saved stays saved whatever becomes of the call.
    if saved.get("rings") and store.ASK_FROM <= local.time() <= store.LAST_AT:
        saved["ask_now"] = True
    return saved


@router.put("/groups/{g}/elder/time", status_code=204)
def set_time(g: str, body: Time, user: User = Depends(current_user)):
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            raise ApiError(404)
        store.set_hour(conn, elder["id"], body.hour)
        stream.hint(policy.active_members(conn, g), "elder", g)


@router.delete("/groups/{g}/elder", status_code=204)
def remove(g: str, user: User = Depends(current_user)):
    """The grandparent, their number, their calls and their messages all go."""
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            return
        conn.execute("DELETE FROM elder_note WHERE elder_id = ?", (elder["id"],))
        conn.execute("DELETE FROM elder WHERE id = ?", (elder["id"],))
        members = policy.active_members(conn, g)
        stream.hint(members, "elder", g)
        stream.hint(members, "snaps", g)


def _nothing_new() -> JSONResponse:
    error = {"code": "nothing_new", "message_key": "elder.nothing_new"}
    return JSONResponse({"error": error}, status_code=409)


@router.post("/groups/{g}/elder/play")
async def play(g: str, user: User = Depends(current_user)):
    """A call inside the app, on the member's own phone. It moves no due date.

    Where the button may ring their real phone, it does that instead (phone.ring), and
    the answer is only {"mode": "phone"}."""
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            raise ApiError(404)
        if elder["consent"] in ("no", "stopped"):
            raise ApiError(409, "elder.off")
        kind = "consent" if elder["consent"] == "pending" else "news"
        hidden = policy.hidden(conn, user.id)
        rings = phone.rings(elder, group)
        found = news.collect(conn, g, elder["news_cursor"], hidden)
        adder = conn.execute(
            "SELECT name, handle FROM app_user WHERE id = ?", (elder["added_by"],)
        ).fetchone()
    if rings:
        phone.remember_ring(user.id, g, await phone.ring(elder["id"]))
        return {"mode": "phone"}
    if kind == "news" and not found:
        return _nothing_new()

    lang = elder["lang"]
    told = await news.script(found, lang, ai.Ctx("elder", user.id, group["world_id"]))
    values = {
        "elder": elder["name"],
        "adder": (adder["name"] or adder["handle"])
        if adder and elder["added_by"] not in hidden
        else group["name"],
        "group": group["name"],
    }
    voice_mode = config.settings().voice_mode
    mode = voice_mode if voice_mode in ("web", "models") else "fake"
    if group["world_id"]:
        mode = visit.mode(user.id, group["world_id"])
    call_id = new_id()
    with db.write() as conn:
        now_there = _elder(conn, g)
        if now_there is None or now_there["id"] != elder["id"]:
            raise ApiError(404)
        conn.execute(
            "INSERT INTO elder_call(id, elder_id, kind, mode, upto_event, started_by, placed_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                call_id,
                elder["id"],
                kind,
                mode,
                found.upto,
                user.id,
                clock.iso(clock.now(group["world_id"])),
            ),
        )

    keys = (
        "consent_no",
        "ask_message",
        "ask_call",
        "ask_time",
        "read_back",
        "sent",
        "bye",
        "urgent",
    )
    lines = {key: i18n.text(lang, f"elder.{key}", values) for key in keys}
    sample = "elder.sample_reply"
    lines["sample_reply"] = i18n.text(lang, sample)
    # Koodu keeps no sound of a call it holds itself; Sarvam's voice agent does, and says so.
    greeting = f"elder.greet_{kind}" + ("_here" if mode == "models" else "")
    answer = {
        "call_id": call_id,
        "mode": mode,
        "kind": kind,
        "lang": lang,
        "sample_lang": lang if sample in i18n.catalogue(lang) else "en",
        "first_message": i18n.text(lang, greeting, values),
        "news": told,
        "lines": lines,
    }
    if group["world_id"] and user.lang != lang:
        ctx = ai.Ctx("elder", user.id, group["world_id"])
        answer["subtitles"] = await visit.subtitles(answer, greeting, found, values, user.lang, ctx)
    if mode == "models":
        held = talk.Talk(lang, kind, answer["first_message"], told, lines)
        talk.begin(call_id, held)
    if mode == "web":
        answer["language_name"] = LANGUAGES[lang].english_name
        answer["elder_name"] = elder["name"]
    return answer


@router.get("/groups/{g}/elder/ring")
async def ring_state(g: str, user: User = Depends(current_user)):
    """What became of the call this person has just placed. 404 to everyone else."""
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
    return {"state": await phone.ring_state(user.id, g)}


class Finished(BaseModel):
    connected: StrictBool
    consent_given: StrictBool
    consent_refused: StrictBool = False
    heard_news: StrictBool
    message: str = Field(max_length=MESSAGE_MAX)
    message_confirmed: StrictBool
    wants_call: StrictBool
    stop: StrictBool
    duration_s: float = Field(ge=0, le=3600)
    message_lang: str = Field(max_length=8)
    call_time: str = Field("", max_length=TIME_MAX)


class Turn(BaseModel):
    role: Literal["user", "bot"]
    text: str = Field(max_length=2000)


class Heard(BaseModel):
    transcript: list[Turn] = Field(max_length=300)


@router.post("/elder-calls/{c}/finish", status_code=204)
def finish(c: str, body: dict, user: User = Depends(current_user)):
    """The transcript of a `web` call is read once and never stored."""
    with db.write() as conn:
        call = conn.execute(
            "SELECT c.*, e.group_id, e.lang FROM elder_call c JOIN elder e ON e.id = c.elder_id"
            " WHERE c.id = ? AND c.due_on IS NULL AND c.started_by = ? AND c.mode != 'phone'",
            (c, user.id),
        ).fetchone()
        if call is None:
            raise ApiError(404)
        policy.require_group(conn, user.id, call["group_id"])
        if call["mode"] == "models":  # the server heard it all; the body says nothing
            talk.end(c)
            return Response(status_code=204)
        try:
            if call["mode"] == "web":
                turns = [(t.role, t.text) for t in Heard.model_validate(body).transcript]
                outcome = transcript.read(turns, call["lang"], call["kind"])
            else:
                outcome = Outcome(**Finished.model_validate(body).model_dump())
        except ValidationError:
            raise ApiError(400) from None
        apply_outcome(c, outcome)
    return Response(status_code=204)


def _own_call(conn: Conn, user: User, call_id: str) -> None:
    """A `models` call still open, started by this person a short while ago."""
    since = clock.iso(clock.now(user.world_id) - START_WITHIN)
    call = conn.execute(
        "SELECT e.group_id FROM elder_call c JOIN elder e ON e.id = c.elder_id"
        " WHERE c.id = ? AND c.started_by = ? AND c.mode = 'models' AND c.state = 'created'"
        " AND c.placed_at > ?",
        (call_id, user.id, since),
    ).fetchone()
    if call is None:
        raise ApiError(404)
    policy.require_group(conn, user.id, call["group_id"])


@router.post("/elder-calls/{c}/turn")
async def turn(
    c: str,
    audio: UploadFile | None = File(None),
    start: bool = Form(False),
    said: str = Form("", max_length=MESSAGE_MAX),
    user: User = Depends(current_user),
):
    """One turn of a `models` call: their answer in (none for silence), the next line out.
    `said` is a ready answer someone trying the demo tapped; nobody else may type one."""
    with db.read() as conn:
        _own_call(conn, user, c)
    held = talk.get(c)
    ctx = ai.Ctx("agent", user.id, user.world_id)
    if start:
        text, listen = talk.line_to_start(held)
    else:
        heard = said if user.world_id else ""
        if audio is not None and not heard:
            clip = await audio.read(MAX_CLIP + 1)
            if len(clip) > MAX_CLIP:
                raise ApiError(413)
            found = (await ai.transcribe(clip, held.lang, ctx, "agent")).value
            if found is None:  # not the same as silence, which would count against them
                raise ApiError(503)
            heard = found
        text, listen = await talk.answer(held, heard, ctx)
    sound = await talk.voice(held, text, ctx)
    if not listen:
        talk.end(c)
    line = {"say": text, "audio": sound, "listen": listen}
    if user.world_id and listen:
        line["answers"] = visit.answers(held.lang, held.step)
    return line


def _claim(user: User) -> str:
    """One signed address for each web call this person has just started, paid ahead."""
    with db.write() as conn:
        since = clock.iso(clock.now(user.world_id) - START_WITHIN)
        call = conn.execute(
            "SELECT c.id, e.group_id FROM elder_call c JOIN elder e ON e.id = c.elder_id"
            " WHERE c.started_by = ? AND c.mode = 'web' AND c.state = 'created'"
            " AND c.attempt_id IS NULL AND c.placed_at > ? ORDER BY c.placed_at DESC",
            (user.id, since),
        ).fetchone()
        if call is None:
            raise ApiError(404)
        policy.require_group(conn, user.id, call["group_id"])
        conn.execute(
            "UPDATE elder_call SET attempt_id = ? WHERE id = ?", (f"web:{call['id']}", call["id"])
        )
    return call["id"]


# One fixed address: the rest of /voice belongs to the voice notes.
@router.get(f"/voice/{SIGNED_PATH}")
async def voice(user: User = Depends(current_user)):
    """The only thing the web SDK may ask of Sarvam through us; we add the key."""
    if config.settings().voice_mode != "web":
        raise ApiError(404)
    call_id = await run_in_threadpool(_claim, user)
    hold = spend.hold("agent", cost(phone.LONGEST_S), ai.Ctx("agent", user.id, user.world_id))
    if hold is None:
        log.error("ALERT agent budget")
        raise ApiError(503)
    with db.write() as conn:
        keep_hold(conn, call_id, hold, user.world_id)
    found = await sarvam.signed_url()
    if found is None:
        with db.write() as conn:
            settle_hold(conn, call_id, 0)
        raise ApiError(503)
    return found


def _time_words(conn: Conn, user: User, group_id: str):
    """For "See translation" and "Listen" under a request to be phoned."""
    policy.require_group(conn, user.id, group_id)
    elder = _elder(conn, group_id)
    if elder is None or not store.wants_call(conn, elder):
        raise ApiError(404)
    said = store.call_time(conn, elder["id"])
    if said is None:
        raise ApiError(404)
    return said["text"], said["lang"] or elder["lang"]


words.register("call_time", _time_words)

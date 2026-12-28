"""HTTP routes (CONTRACTS 2, T11 rows).

No answer says how a call went: not the state, the tries, busy or how long it took.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import time, timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, StrictBool, ValidationError
from starlette.concurrency import run_in_threadpool

from koodu import ai, clock, config, db, i18n, limits, media, policy, stream, tulsi, words
from koodu.ai import spend
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.demo import sample
from koodu.features.elder import (
    agent,
    family_graph,
    news,
    sarvam,
    starters,
    store,
    talk,
    transcript,
)
from koodu.features.elder.outcome import (
    MESSAGE_MAX,
    TIME_MAX,
    Outcome,
    apply_outcome,
    cost,
    keep_hold,
    settle_hold,
)
from koodu.features.elder.phone import LONGEST_S
from koodu.features.moments import view as moments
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


def _is_sample(group, elder) -> bool:
    """The grandparent every demo has: drawn, and without a number."""
    return bool(group["world_id"] and not elder["phone_hash"])


def _card(conn: Conn, user: User, group) -> dict:
    mode = config.settings().voice_mode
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
    ready = state != "off" and (
        elder["consent"] == "pending"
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
    phone = store.masked(elder["phone_enc"]) if elder["added_by"] == user.id else None
    if phone:
        card["phone_masked"] = phone
    if _is_sample(group, elder):
        card["photo"] = f"/api/groups/{group['id']}/elder/photo"
    said = store.call_time(conn, elder["id"]) if card["wants_call"] else None
    if said:
        card["call_time"] = said
    # Told to nobody else: the others see that a call is wanted, not whose it would be.
    if card["wants_call"] and store.call_who(conn, elder["id"]) == user.id:
        card["asked_for_you"] = True
    return card


@router.get("/groups/{g}/elder")
def card(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        return _card(conn, user, group)


@router.get("/groups/{g}/elder/photo")
def photo(g: str, user: User = Depends(current_user)):
    """The drawn portrait of a demo's grandparent. A real one has no picture here."""
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None or not _is_sample(group, elder):
            raise ApiError(404)
    content = sample.picture(sample.data()["elder"]["picture"])
    return Response(content, media_type="image/webp", headers={"Cache-Control": "private"})


@router.post("/groups/{g}/elder")
def add(g: str, body: NewElder, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        name = " ".join(body.name.split())
        phone = store.number(body.phone)
        language = LANGUAGES.get(body.lang)
        if not phone:
            raise ApiError(400, "errors.phone")
        if not (name and language and language.call and body.asked):
            raise ApiError(400)
        taken = conn.execute(
            "SELECT 1 FROM elder WHERE group_id = ? OR phone_hash = ?", (g, store.phone_hash(phone))
        ).fetchone()
        if taken:
            raise ApiError(409)  # which of the two is not said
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
                store.encrypt(phone),
                store.phone_hash(phone),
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
        return _card(conn, user, group)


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
    """The grandparent, their number, their calls, their messages and their voice all go."""
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            return
        sounds = conn.execute(
            "SELECT v.file FROM elder_voice v JOIN elder_note n ON n.id = v.note_id"
            " WHERE n.elder_id = ?",
            (elder["id"],),
        ).fetchall()
        media.drop(conn, *(row["file"] for row in sounds))
        conn.execute("DELETE FROM elder_note WHERE elder_id = ?", (elder["id"],))
        conn.execute("DELETE FROM elder WHERE id = ?", (elder["id"],))
        members = policy.active_members(conn, g)
        stream.hint(members, "elder", g)
        stream.hint(members, "snaps", g)


def _nothing_new() -> JSONResponse:
    error = {"code": "nothing_new", "message_key": "elder.nothing_new"}
    return JSONResponse({"error": error}, status_code=409)


def _family(group_id: str, holder: str):
    def read() -> family_graph.FamilyGraph:
        with db.read() as conn:
            return family_graph.for_grandparent(conn, group_id, holder)

    return read


@router.post("/groups/{g}/elder/starters/{m}")
async def starter(g: str, m: str, user: User = Depends(current_user)):
    """Something to ask the grandparent about a photo of this courtyard."""
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        moment = moments.require(conn, m, user.id)
        if elder is None or g not in moments.groups_of(conn, moment["id"]):
            raise ApiError(404)
        if not starters.is_kept(conn, g, m, elder["lang"], user.id):
            limits.take(conn, "ask_ai", user.id)
    ctx = ai.Ctx("elder", user.id, group["world_id"])
    found = await starters.for_photo(g, m, elder["lang"], ctx, user.id)
    if found is None:
        raise ApiError(404)
    if not found.id:  # the plain question is a fixed line, so it needs no translation
        lang = user.lang if user.lang in LANGUAGES else "en"
        return {
            "id": "",
            "text": i18n.text(lang, "elder.starter_plain"),
            "lang": lang,
            "source": found.source,
        }
    return {"id": found.id, "text": found.text, "lang": found.lang, "source": found.source}


@router.post("/groups/{g}/elder/play")
async def play(g: str, user: User = Depends(current_user)):
    """A call inside the app, on the member's own phone. It moves no due date."""
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            raise ApiError(404)
        if elder["consent"] in ("no", "stopped"):
            raise ApiError(409)
        kind = "consent" if elder["consent"] == "pending" else "news"
        hidden = policy.hidden(conn, user.id)
        found = news.collect(conn, g, elder["news_cursor"], hidden)
        adder = conn.execute(
            "SELECT name, handle FROM app_user WHERE id = ?", (elder["added_by"],)
        ).fetchone()
        names = policy.names(conn, g, but=hidden) + [elder["name"], group["name"]]
    if kind == "news" and not found:
        return _nothing_new()

    lang = elder["lang"]
    ctx = ai.Ctx("elder", user.id, group["world_id"])
    told, starter = await asyncio.gather(
        news.script(found, lang, ctx), starters.for_news(found, g, lang, ctx, user.id)
    )
    reads = user.lang if user.lang in LANGUAGES else "en"
    values = {
        "elder": elder["name"],
        "adder": (adder["name"] or adder["handle"])
        if adder and elder["added_by"] not in hidden
        else group["name"],
        "group": group["name"],
    }
    voice_mode = config.settings().voice_mode
    mode = voice_mode if voice_mode in ("web", "models") else "fake"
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
                # The demo's grandparent can hear the same news again, for the next person.
                elder["news_cursor"] if _is_sample(group, elder) else found.upto,
                user.id,
                clock.iso(clock.now(group["world_id"])),
            ),
        )
        if starter:
            starters.said(conn, starter)

    keys = (
        "consent_no",
        "who",
        "who_consent",
        "who_news",
        "ask_stop",
        "later",
        "ask_message",
        "ask_call",
        "ask_time",
        "read_back",
        "read_back_voice",
        "sent",
        "not_sent",
        "bye",
        "urgent",
    )
    lines = {key: i18n.text(lang, f"elder.{key}", values) for key in keys}
    sample = "elder.sample_reply"
    lines["sample_reply"] = i18n.text(lang, sample)
    # Koodu does not record a call it holds itself, only a message they agree to send in their
    # own voice. Sarvam's voice agent records the call, and says so.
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
    if starter:
        answer["starter"] = starters.spoken(starter, lang)
    if reads != lang:  # whoever holds the phone may not speak the grandparent's language
        answer["subtitles"] = {
            "first_message": i18n.text(reads, greeting, values),
            "news": ai.subtitles(news.plain(found), reads),
            **({"starter": await starters.under(starter, reads, ctx)} if starter else {}),
            "lines": {key: i18n.text(reads, f"elder.{key}", values) for key in lines},
        }
    if mode == "models":
        held = talk.Talk(lang, kind, answer["first_message"], told, lines, names)
        held.family, held.reads = _family(g, user.id), reads
        if starter:
            held.starter = answer["starter"]
            held.focus = agent.Focus(item=starter.item)
        talk.begin(call_id, held)
        # The greeting is made while the phone rings, and the news while the greeting is heard.
        talk.prepare(held, held.first, ai.Ctx("agent", user.id, user.world_id))
    if mode == "web":
        answer["language_name"] = LANGUAGES[lang].english_name
        answer["elder_name"] = elder["name"]
    return answer


@router.post("/groups/{g}/elder/called", status_code=204)
def called(g: str, user: User = Depends(current_user)):
    """Someone rang them, on any phone. The request is met and the plant has heard people
    talk. Who rang is not stored and no answer says it."""
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            raise ApiError(404)
        conn.execute("UPDATE elder SET wants_call = 0 WHERE id = ?", (elder["id"],))
        conn.execute("DELETE FROM elder_call_time WHERE elder_id = ?", (elder["id"],))
        conn.execute("DELETE FROM elder_call_who WHERE elder_id = ?", (elder["id"],))
        tulsi.add(conn, g, None, "call")
        members = policy.active_members(conn, g)
        stream.hint(members, "elder", g)
        stream.hint(members, "plant", g)


class Finished(BaseModel):
    connected: StrictBool
    consent_given: StrictBool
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
            " WHERE c.id = ? AND c.due_on IS NULL AND c.started_by = ?",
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
    text: str = Form("", max_length=MESSAGE_MAX),
    start: bool = Form(False),
    user: User = Depends(current_user),
):
    """One turn of a `models` call: their answer in (none for silence), the next line out.
    `text` is an answer typed for them, for when there is no microphone."""
    with db.read() as conn:
        _own_call(conn, user, c)
    held = talk.get(c)
    ctx = ai.Ctx("agent", user.id, user.world_id)
    if start:
        line, listen = talk.line_to_start(held)
        talk.prepare(held, talk.after_yes(held), ctx)
    else:
        heard, clip = text, b""
        if audio is not None:
            clip = await audio.read(MAX_CLIP + 1)
            if len(clip) > MAX_CLIP:
                raise ApiError(413)
            found = (await ai.transcribe(clip, held.lang, ctx, "agent", held.names)).value
            if found is None:  # not the same as silence, which would count against them
                raise ApiError(503)
            heard = found
        line, listen = await talk.answer(held, heard, ctx, clip)
        talk.prepare_next(held, ctx)
    sound = await talk.voice(held, line, ctx)
    if not listen:
        talk.end(c)
    said = {"say": line, "audio": sound, "listen": listen}
    if held.under and held.reads != held.lang:
        said["under"] = held.under  # this line for whoever holds the phone
    return said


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
    hold = spend.hold("agent", cost(LONGEST_S), ai.Ctx("agent", user.id, user.world_id))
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


@router.get("/elder-notes/{n}/voice")
def note_voice(n: str, user: User = Depends(current_user)):
    """A message in the grandparent's own voice, for their family's courtyard only."""
    with db.read() as conn:
        row = conn.execute(
            "SELECT n.group_id, v.file FROM elder_note n JOIN elder_voice v ON v.note_id = n.id"
            " WHERE n.id = ?",
            (n,),
        ).fetchone()
        if row is None:
            raise ApiError(404)
        policy.require_group(conn, user.id, row["group_id"])
        return media.reply(conn, row["file"])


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


def _starter_words(conn: Conn, user: User, id: str):
    """For "See translation" and "Listen" under a question about a photo."""
    row = conn.execute(
        "SELECT * FROM talk_starter WHERE id = ? AND moment_id IS NOT NULL AND text != ''", (id,)
    ).fetchone()
    if row is None:
        raise ApiError(404)
    policy.require_group(conn, user.id, row["group_id"])
    moments.require(conn, row["moment_id"], user.id)
    return row["text"], row["lang"]


words.register("starter", _starter_words)

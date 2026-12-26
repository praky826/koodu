"""HTTP routes (CONTRACTS 2, T11 rows).

No answer says how a call went: not the state, the tries, busy or how long it took.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse, Response
from pydantic import BaseModel, Field, StrictBool, ValidationError

from koodu import ai, clock, config, db, i18n, policy, stream
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.elder import news, store
from koodu.features.elder.outcome import MESSAGE_MAX, Outcome, apply_outcome
from koodu.ids import new_id
from koodu.languages import LANGUAGES

router = APIRouter()

NAME_MAX = 40
NEWS_BEFORE = timedelta(days=2)


class NewElder(BaseModel):
    name: str = Field(max_length=NAME_MAX)
    phone: str = Field(max_length=20)
    lang: str = Field(max_length=8)
    asked: StrictBool


def _elder(conn: Conn, group_id: str):
    return conn.execute("SELECT * FROM elder WHERE group_id = ?", (group_id,)).fetchone()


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
        }
    state = store.status(conn, elder, group)
    ready = state != "off" and (
        elder["consent"] == "pending"
        or bool(news.collect(conn, group["id"], elder["news_cursor"]))
    )
    card = {
        "name": elder["name"],
        "lang": elder["lang"],
        "status": state,
        "news_ready": ready,
        "wants_call": state != "off" and store.wants_call(conn, elder),
        "mode": mode,
    }
    phone = store.masked(elder["phone_enc"]) if elder["added_by"] == user.id else None
    if phone:
        card["phone_masked"] = phone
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
        phone = store.number(body.phone)
        language = LANGUAGES.get(body.lang)
        if not (name and phone and language and language.call and body.asked):
            raise ApiError(400)
        taken = conn.execute(
            "SELECT 1 FROM elder WHERE group_id = ? OR phone_hash = ?", (g, store.phone_hash(phone))
        ).fetchone()
        if taken:
            raise ApiError(409)
        now = clock.now(group["world_id"])
        local = store.local(group, now)
        due = local.date() + timedelta(days=0 if local.time() < store.CALL_AT else 1)
        cursor = conn.execute(
            "SELECT COALESCE(MAX(id), 0) FROM event WHERE group_id = ? AND created_at < ?",
            (g, clock.iso(now - NEWS_BEFORE)),
        ).fetchone()[0]
        conn.execute(
            "INSERT INTO elder(id, group_id, name, phone_enc, phone_hash, lang, added_by,"
            " next_due, news_cursor, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                new_id(),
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
        stream.hint(policy.active_members(conn, g), "elder", g)
        return _card(conn, user, group)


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
    """A call inside the app, on the member's own phone. It moves no due date."""
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        elder = _elder(conn, g)
        if elder is None:
            raise ApiError(404)
        if elder["consent"] in ("no", "stopped"):
            raise ApiError(409)
        kind = "consent" if elder["consent"] == "pending" else "news"
        found = news.collect(conn, g, elder["news_cursor"])
        adder = conn.execute(
            "SELECT name, handle FROM app_user WHERE id = ?", (elder["added_by"],)
        ).fetchone()
    if kind == "news" and not found:
        return _nothing_new()

    lang = elder["lang"]
    told = await news.script(found, lang, ai.Ctx("elder", user.id, group["world_id"]))
    values = {
        "elder": elder["name"],
        "adder": (adder["name"] or adder["handle"]) if adder else group["name"],
        "group": group["name"],
    }
    mode = "web" if config.settings().voice_mode == "web" else "fake"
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

    keys = ("consent_no", "ask_message", "read_back", "sent", "bye")
    lines = {key: i18n.text(lang, f"elder.{key}", values) for key in keys}
    sample = "elder.sample_reply"
    lines["sample_reply"] = i18n.text(lang, sample)
    answer = {
        "call_id": call_id,
        "mode": mode,
        "kind": kind,
        "lang": lang,
        "sample_lang": lang if sample in i18n.catalogue(lang) else "en",
        "first_message": i18n.text(lang, f"elder.greet_{kind}", values),
        "news": told,
        "lines": lines,
    }
    if mode == "web":
        answer["language_name"] = LANGUAGES[lang].english_name
    return answer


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


@router.post("/elder-calls/{c}/finish", status_code=204)
def finish(c: str, body: dict, user: User = Depends(current_user)):
    with db.write() as conn:
        call = conn.execute(
            "SELECT c.*, e.group_id FROM elder_call c JOIN elder e ON e.id = c.elder_id"
            " WHERE c.id = ? AND c.due_on IS NULL AND c.started_by = ?",
            (c, user.id),
        ).fetchone()
        if call is None:
            raise ApiError(404)
        policy.require_group(conn, user.id, call["group_id"])
        try:
            outcome = Outcome(**Finished.model_validate(body).model_dump())
        except ValidationError:
            raise ApiError(400) from None
        apply_outcome(c, outcome)
    return Response(status_code=204)

"""HTTP routes for family memories.

The recording or the words are saved first. Writing down, title and summary come after,
outside any transaction, and a failure there never costs the person their story.
"""

from __future__ import annotations

import json
import math
from typing import Annotated, Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field

from koodu import (
    ai,
    clock,
    db,
    events,
    limits,
    media,
    policy,
    quests,
    scheduler,
    stream,
    tulsi,
)
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.memories import store
from koodu.features.voice import audio
from koodu.ids import new_id
from koodu.languages import LANGUAGES

router = APIRouter()

TEXT_MAX = 4000
VOICE_MAX_S = 180  # the recorder's limit
TITLE_MAX = 120
OPENS_AT = (0, 2, 3)  # the plant stage that opens each depth of question

Visibility = Literal["group", "selected", "private"]


# --- questions --------------------------------------------------------------------------


@router.get("/memories/question")
async def question(
    g: str,
    depth: int = Query(0, ge=0, le=2),
    skip: Annotated[list[str] | None, Query()] = None,
    user: User = Depends(current_user),
):
    """One question. A depth the plant has not reached yet gives the deepest open one."""
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        limits.take(conn, "ask_ai", user.id)
        stage = tulsi.best_stage(conn, g)
        about = conn.execute("SELECT * FROM group_about WHERE group_id = ?", (g,)).fetchone()
        told = [m["question"] for m in store.visible(conn, user.id, g, False) if m["question"]]
        size = len(policy.active_members(conn, g))
    is_open = [stage >= start for start in OPENS_AT]
    while not is_open[depth]:
        depth -= 1
    found = await make.question(
        depth,
        {
            "type": group["type"],
            "about": about["about"] if about else "",
            "interests": json.loads(about["interests_json"]) if about else [],
            "size": size,
        },
        told[:10] + [s[:300] for s in (skip or [])[-10:]],
        ai.Ctx("text", user.id, user.world_id),
    )
    return {
        "id": store.asked(user, found.value),
        "question": found.value,
        "source": found.source,
        "depth": depth,
        "open": is_open,
    }


# --- telling ----------------------------------------------------------------------------


def _chosen(conn: Conn, user_id: str, group_id: str, to: list[str]) -> set[str]:
    """People of this courtyard. Someone blocked either way is left out without a word."""
    wanted = set(to) - {user_id} - policy.hidden(conn, user_id)
    if wanted - policy.active_members(conn, group_id):
        raise ApiError(404)
    if not wanted:
        raise ApiError(400)
    return wanted


def _ids(text: str) -> list[str]:
    try:
        value = json.loads(text)
    except (ValueError, RecursionError):
        raise ApiError(400) from None
    if not isinstance(value, list) or not all(isinstance(id, str) for id in value):
        raise ApiError(400)
    return value


def _shared(conn: Conn, memory) -> None:
    """The courtyard can see it from now on: an event, the plant, today's quest, a hint."""
    group, author = memory["group_id"], memory["author_id"]
    events.record(conn, group, "memory", author, memory["id"])
    tulsi.add(conn, group, author, "memory")
    quests.did(conn, group, author, "memory")
    stream.hint(policy.active_members(conn, group), "plant", group)


def _unshared(conn: Conn, memory) -> None:
    """It leaves the courtyard. What the plant grew stays."""
    conn.execute("DELETE FROM event WHERE kind = 'memory' AND ref_id = ?", (memory["id"],))
    stream.hint(policy.active_members(conn, memory["group_id"]), "plant", memory["group_id"])


def _again(conn: Conn, user_id: str, client_id: str):
    return conn.execute(
        "SELECT * FROM memory WHERE author_id = ? AND client_id = ?", (user_id, client_id)
    ).fetchone()


@router.post("/memories")
def tell(
    background: BackgroundTasks,
    g: str = Form(max_length=64),
    client_id: str = Form(min_length=1, max_length=64),
    question: str = Form("", max_length=300),
    kind: Literal["voice", "text"] = Form(),
    text: str = Form("", max_length=TEXT_MAX),
    len_s: float = Form(0),
    lang: str = Form("en"),
    visibility: Visibility = Form("private"),
    to: str = Form("[]", max_length=20000),
    reply_to: str | None = Form(None, max_length=64),
    audio_file: UploadFile | None = File(None, alias="audio"),
    user: User = Depends(current_user),
):
    if lang not in LANGUAGES:
        raise ApiError(400)
    with db.read() as conn:  # refuse before a file is read
        policy.require_group(conn, user.id, g)
    clip = None
    if kind == "voice":
        if audio_file is None or not (math.isfinite(len_s) and 0 < len_s <= VOICE_MAX_S):
            raise ApiError(400)
        clip = audio.read(audio_file.file)
        text = ""
    elif not text.strip():
        raise ApiError(400)
    file = media.keep(clip[0], clip[1]) if clip else None
    stored = False
    try:
        with db.write() as conn:
            if old := _again(conn, user.id, client_id):  # the same story, sent twice
                return store.shape(conn, user.id, old)
            policy.require_group(conn, user.id, g)
            parent = None
            if reply_to:
                parent = store.find(conn, user.id, reply_to)
                if parent["reply_to"] or parent["group_id"] != g:
                    raise ApiError(400)
                visibility = parent["visibility"]  # it follows the memory it answers
            people = set()
            if visibility == "selected" and parent is None:
                people = _chosen(conn, user.id, g, _ids(to))
            limits.take(conn, "memory", user.id)
            id = new_id()
            if clip:
                media.own(conn, file, user.id, clip[2])
            conn.execute(
                "INSERT INTO memory(id, client_id, author_id, group_id, reply_to, kind, question,"
                " lang, text, state, visibility, file, mime, len_s, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'working', ?, ?, ?, ?, ?)",
                (
                    id,
                    client_id,
                    user.id,
                    g,
                    reply_to or None,
                    kind,
                    "" if parent else question.strip(),
                    lang,
                    text.strip(),
                    visibility,
                    file,
                    clip[2] if clip else None,
                    len_s if clip else 0,
                    clock.iso(clock.now(user.world_id)),
                ),
            )
            conn.executemany(
                "INSERT INTO memory_to(memory_id, user_id) VALUES (?, ?)",
                [(id, person) for person in people],
            )
            memory = store.find(conn, user.id, id)
            if parent is not None:
                if visibility == "group":
                    with_someone = parent["author_id"] != user.id
                    tulsi.add(conn, g, user.id, "memory", together=with_someone)
                    stream.hint(policy.active_members(conn, g), "plant", g)
                else:
                    seen_by = store.audience(conn, parent) | {parent["author_id"], user.id}
                    stream.hint(seen_by, "plant", g)
            elif visibility == "group":
                _shared(conn, memory)
            elif people:
                stream.hint(people, "plant", g)
            answer = store.shape(conn, user.id, memory)
        stored = True
    finally:
        if not stored:
            media.discard(file)
    background.add_task(_write_down, id, clip[0] if clip else None, user)
    return answer


async def _write_down(id: str, clip: bytes | None, user: User) -> None:
    """Dictate, then a title and a summary. No transaction is open while waiting."""
    with db.read() as conn:
        memory = conn.execute("SELECT * FROM memory WHERE id = ?", (id,)).fetchone()
    if memory is None:
        return
    heard, said = memory["text"], None
    title, summary, source = "", "", ""
    if clip is not None:
        ctx = ai.Ctx("stt", user.id, user.world_id)
        result = await make.dictate(clip, memory["lang"], memory["len_s"], ctx)
        source = result.source
        if result.value:
            heard, said = result.value["heard"], result.value["text"]
    # A sample transcript is not their story, so nothing is made from it.
    if (said or heard) and not (clip is not None and source == "fake"):
        ctx = ai.Ctx("text", user.id, user.world_id)
        card = await make.memory_card(said or heard, memory["lang"], ctx)
        title, summary = card.value["title"], card.value["summary"]
        source = source or card.source
    with db.write() as conn:
        # Anything the person changed meanwhile stays as they left it.
        conn.execute(
            "UPDATE memory SET text = ?, transcript = ?, title = ?, summary = ?, source = ?,"
            " state = 'ready' WHERE id = ? AND state = 'working'",
            (heard, said, title, summary, source, id),
        )
        memory = conn.execute("SELECT * FROM memory WHERE id = ?", (id,)).fetchone()
        if memory is not None:
            above = memory
            if memory["reply_to"]:
                above = conn.execute(
                    "SELECT * FROM memory WHERE id = ?", (memory["reply_to"],)
                ).fetchone()
            people = store.audience(conn, above) | {above["author_id"], user.id}
            stream.hint(people, "plant", memory["group_id"])
    scheduler.wake(clock.real_now())  # Ask Koodu reads it now, not at the next minute


# --- the library ------------------------------------------------------------------------


@router.get("/memories")
def library(
    g: str | None = None,
    mine: bool = False,
    replies: bool = False,
    user: User = Depends(current_user),
):
    with db.read() as conn:
        if g:
            policy.require_group(conn, user.id, g)
        return [
            store.shape(conn, user.id, m) for m in store.visible(conn, user.id, g, mine, replies)
        ]


@router.get("/memories/{id}")
def one(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        memory = store.find(conn, user.id, id)
        hidden = policy.hidden(conn, user.id)
        replies = conn.execute(
            "SELECT * FROM memory WHERE reply_to = ? ORDER BY created_at, rowid", (id,)
        ).fetchall()
        shown = [store.shape(conn, user.id, r) for r in replies if r["author_id"] not in hidden]
        member = policy.is_member(conn, memory["group_id"], user.id)
        return store.shape(conn, user.id, memory) | {"replies": shown, "can_reply": member}


@router.get("/memories/{id}/audio")
def sound(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return media.reply(conn, store.find(conn, user.id, id)["file"])


class Change(BaseModel):
    title: str | None = Field(None, max_length=TITLE_MAX)
    words: str | None = Field(None, max_length=TEXT_MAX)
    visibility: Visibility | None = None
    to: list[str] | None = Field(None, max_length=200)


def _own(conn: Conn, user_id: str, id: str):
    memory = store.find(conn, user_id, id)
    if memory["author_id"] != user_id:
        raise ApiError(404)
    return memory


@router.patch("/memories/{id}")
def change(id: str, body: Change, user: User = Depends(current_user)):
    with db.write() as conn:
        memory = _own(conn, user.id, id)
        if body.title is not None:
            conn.execute(
                "UPDATE memory SET title = ?, state = 'ready' WHERE id = ?",
                (body.title.strip(), id),
            )
        old_words = memory["transcript"] or memory["text"]
        if body.words is not None and body.words.strip() != old_words:
            said = body.words.strip()
            if not said and memory["kind"] == "text":
                raise ApiError(400)
            # The summary was made from the old words. Nothing of a sample is left.
            conn.execute(
                "UPDATE memory SET transcript = ?, text = ?, summary = '', source = 'own',"
                " state = 'ready' WHERE id = ?",
                (said if memory["kind"] == "voice" else None, said, id),
            )
        if body.visibility is not None:
            if memory["reply_to"]:
                raise ApiError(400)  # a reply follows the memory it answers
            _set_visibility(conn, memory, body.visibility, body.to or [])
        return store.shape(conn, user.id, store.find(conn, user.id, id))


def _set_visibility(conn: Conn, memory, visibility: str, to: list[str]) -> None:
    id, group, author = memory["id"], memory["group_id"], memory["author_id"]
    before = store.audience(conn, memory)
    people = set()
    if visibility != "private":
        policy.require_group(conn, author, group)
    if visibility == "selected":
        people = _chosen(conn, author, group, to)
    conn.execute(
        "UPDATE memory SET visibility = ? WHERE id = ? OR reply_to = ?", (visibility, id, id)
    )
    conn.execute("DELETE FROM memory_to WHERE memory_id = ?", (id,))
    conn.executemany(
        "INSERT INTO memory_to(memory_id, user_id) VALUES (?, ?)", [(id, p) for p in people]
    )
    now = conn.execute("SELECT * FROM memory WHERE id = ?", (id,)).fetchone()
    if visibility == "group" and memory["visibility"] != "group":
        _shared(conn, now)
    elif memory["visibility"] == "group" and visibility != "group":
        _unshared(conn, now)
    else:
        stream.hint(before | people, "plant", group)


@router.delete("/memories/{id}", status_code=204)
def remove(id: str, user: User = Depends(current_user)):
    """The recording, the words, the summary and every reply go together."""
    with db.write() as conn:
        memory = _own(conn, user.id, id)
        files = [
            row["file"]
            for row in conn.execute(
                "SELECT file FROM memory WHERE id = ? OR reply_to = ?", (id, id)
            )
        ]
        if memory["reply_to"]:
            memory_above = conn.execute(
                "SELECT * FROM memory WHERE id = ?", (memory["reply_to"],)
            ).fetchone()
            people = store.audience(conn, memory_above) | {memory_above["author_id"]}
        else:
            people = store.audience(conn, memory)
        conn.execute("DELETE FROM event WHERE kind = 'memory' AND ref_id = ?", (id,))
        conn.execute("DELETE FROM memory WHERE id = ?", (id,))
        media.drop(conn, *files)
        stream.hint(people | {user.id}, "plant", memory["group_id"])

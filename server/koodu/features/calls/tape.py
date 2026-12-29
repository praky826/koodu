"""Recording a group call, by those who agree, and what becomes of it.

Each person's own device records its own microphone, only after that person said yes, and
sends a short piece at a time. A piece is turned into text at once and its sound is never
stored. When the recording stops, Koodu writes a short summary and picks out what may be
worth keeping, each from one person's words. Only that person sees their picks, and only they
can keep one: it then becomes an echo of theirs. All the rest goes when everyone is done, or
after a week.

Who said no, or has not answered, is stored nowhere. A yes taken back takes the person's
words, picks and the summary with it (triggers in schema.py).
"""

from __future__ import annotations

import asyncio
import logging
import math
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field

from koodu import ai, clock, db, limits, policy, scheduler, stream
from koodu.ai import ask
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.calls import presence
from koodu.features.memories import routes as memories
from koodu.features.memories import store
from koodu.features.voice import audio
from koodu.ids import new_id
from koodu.scheduler import Job

log = logging.getLogger("koodu.calls")
router = APIRouter()

LONGEST = timedelta(minutes=30)
PIECE_S = 30  # the longest sound one request to the speech service takes
LAST_PIECES = timedelta(seconds=45)  # after the end, for pieces still on their way
KEPT_FOR = timedelta(days=7)
MOST_PIECES = 200  # from one person in one recording
TRIES = 3
LEAST_REST = 8  # words: fewer than this beside the picks is only "yes, yes"


# --- while the call is on ---------------------------------------------------------------


def _on(conn: Conn, group_id: str):
    return conn.execute(
        "SELECT * FROM call_tape WHERE group_id = ? AND state = 'on'", (group_id,)
    ).fetchone()


def _said_yes(conn: Conn, tape_id: str) -> set[str]:
    rows = conn.execute("SELECT user_id FROM call_yes WHERE tape_id = ?", (tape_id,))
    return {r["user_id"] for r in rows}


def view(conn: Conn, group_id: str, user_id: str) -> dict | None:
    """What everyone in the call is told: that a recording is on, and whether they are in it.
    Not who else is."""
    tape = _on(conn, group_id)
    return tape and {"id": tape["id"], "mine": user_id in _said_yes(conn, tape["id"])}


def _tell(conn: Conn, group_id: str) -> None:
    there = {r["user_id"] for r in presence.there(conn, group_id)}
    stream.hint(there, "tape", group_id)


def stop(conn: Conn, tape, world_id: str | None) -> None:
    now = clock.iso(clock.now(world_id))
    conn.execute(
        "UPDATE call_tape SET state = 'writing', stopped_at = ? WHERE id = ?", (now, tape["id"])
    )
    _tell(conn, tape["group_id"])
    scheduler.wake(clock.real_now() + LAST_PIECES + timedelta(seconds=1))


def tend(conn: Conn, group) -> None:
    """End a recording when the call is over, when nobody who agreed is left in it, or when it
    has run for long enough."""
    tape = _on(conn, group["id"])
    if tape is None:
        return
    there = {r["user_id"] for r in presence.there(conn, group["id"])}
    old = clock.parse(tape["started_at"]) + LONGEST <= clock.now(group["world_id"])
    if old or not there & _said_yes(conn, tape["id"]):
        stop(conn, tape, group["world_id"])


def _in_call(conn: Conn, user: User, group_id: str):
    group = policy.require_group(conn, user.id, group_id)
    if user.id not in {r["user_id"] for r in presence.there(conn, group_id)}:
        raise ApiError(404)
    return group


class Answer(BaseModel):
    yes: bool


@router.post("/groups/{g}/call/tape")
def answer(g: str, body: Answer, user: User = Depends(current_user)):
    """A yes records me from now on, and starts the recording if there is none. A no takes
    back a yes, with everything I said; from someone who never agreed it changes nothing."""
    with db.write() as conn:
        group = _in_call(conn, user, g)
        tape = _on(conn, g)
        if body.yes:
            if tape is None:
                limits.take(conn, "call_tape", g)
                conn.execute(
                    "INSERT INTO call_tape(id, group_id, started_at) VALUES (?, ?, ?)",
                    (new_id(), g, clock.iso(clock.now(group["world_id"]))),
                )
                tape = _on(conn, g)
            conn.execute(
                "INSERT OR IGNORE INTO call_yes(tape_id, user_id) VALUES (?, ?)",
                (tape["id"], user.id),
            )
            _tell(conn, g)
        elif tape is not None:
            _take_back(conn, tape["id"], user.id)
            tend(conn, group)
        return {"tape": view(conn, g, user.id)}


@router.post("/groups/{g}/call/tape/stop")
def end(g: str, user: User = Depends(current_user)):
    """Anyone in the call may stop it, for everyone."""
    with db.write() as conn:
        group = _in_call(conn, user, g)
        if tape := _on(conn, g):
            stop(conn, tape, group["world_id"])
    return {"tape": None}


def _mine(conn: Conn, user: User, g: str, tape_id: str):
    """A recording I agreed to and that still takes sound."""
    policy.require_group(conn, user.id, g)
    tape = conn.execute(
        "SELECT t.* FROM call_tape t JOIN call_yes y ON y.tape_id = t.id AND y.user_id = ?"
        " WHERE t.id = ? AND t.group_id = ? AND t.state != 'ready' AND y.done = 0",
        (user.id, tape_id, g),
    ).fetchone()
    if tape is None:
        raise ApiError(404)
    return tape


@router.post("/groups/{g}/call/tape/{id}/piece")
async def piece(
    g: str,
    id: str,
    len_s: float = Form(),
    ago_s: float = Form(0),
    sound: UploadFile = File(alias="audio"),
    user: User = Depends(current_user),
):
    """One stretch of my own talk. `ago_s`: how long before now it began."""
    if not (math.isfinite(len_s) and 0 < len_s <= PIECE_S and math.isfinite(ago_s)):
        raise ApiError(400)
    with db.read() as conn:
        tape = _mine(conn, user, g, id)
        said = conn.execute(
            "SELECT count(*) AS n FROM call_line WHERE tape_id = ? AND user_id = ?", (id, user.id)
        ).fetchone()
        if said["n"] >= MOST_PIECES:
            raise ApiError(429)
        names = [
            r["name"] or r["handle"]
            for r in conn.execute(
                "SELECT id, name, handle FROM app_user WHERE id IN"
                " (SELECT user_id FROM member WHERE group_id = ? AND left_at IS NULL)",
                (g,),
            )
        ]
    began = clock.now(user.world_id) - timedelta(seconds=min(max(ago_s, 0), 120))
    at = (began - clock.parse(tape["started_at"])).total_seconds()
    clip = (await asyncio.to_thread(audio.read, sound.file))[0]
    heard = await ask.hear(clip, names, ai.Ctx("ask", user.id, user.world_id))
    if not heard.value:
        return {"heard": False}
    with db.write() as conn:
        _mine(conn, user, g, id)  # still agreed, after the wait
        conn.execute(
            "INSERT INTO call_line(id, tape_id, user_id, at_s, text) VALUES (?, ?, ?, ?, ?)",
            (new_id(), id, user.id, at, heard.value),
        )
        if heard.source == "fake":
            conn.execute("UPDATE call_tape SET source = 'fake' WHERE id = ?", (id,))
    return {"heard": True}


@router.post("/groups/{g}/call/tape/{id}/done", status_code=204)
def done(g: str, id: str, user: User = Depends(current_user)) -> None:
    """My last piece has been sent."""
    with db.write() as conn:
        tape = _mine(conn, user, g, id)
        if tape["state"] == "on":  # I left and may come back
            return
        conn.execute(
            "UPDATE call_yes SET done = 1 WHERE tape_id = ? AND user_id = ?", (id, user.id)
        )
    scheduler.wake(clock.real_now())


# --- writing it down --------------------------------------------------------------------


def _due(conn: Conn, world_id: str | None) -> list[str]:
    since = clock.iso(clock.now(world_id) - LAST_PIECES)
    rows = conn.execute(
        "SELECT t.id FROM call_tape t JOIN grp g ON g.id = t.group_id"
        " WHERE g.world_id IS ? AND t.state = 'writing' AND (t.stopped_at <= ?"
        "  OR NOT EXISTS (SELECT 1 FROM call_yes y WHERE y.tape_id = t.id AND y.done = 0))",
        (world_id, since),
    )
    return [r["id"] for r in rows]


def _lines(conn: Conn, tape_id: str) -> list:
    return conn.execute(
        "SELECT l.id, l.user_id, l.text, u.name, u.handle FROM call_line l"
        " JOIN app_user u ON u.id = l.user_id WHERE l.tape_id = ? ORDER BY l.at_s, l.rowid",
        (tape_id,),
    ).fetchall()


async def write_all(world_id: str | None = None) -> None:
    while True:
        with db.read() as conn:
            due = _due(conn, world_id)
        if not due:
            return
        for id in due:
            try:
                await _write(id, world_id)
            except Exception as error:
                # No detail: an error's text could carry people's words.
                log.warning("call not written down: %s", type(error).__name__)
                with db.write() as conn:
                    conn.execute("DELETE FROM call_tape WHERE id = ?", (id,))


async def _write(id: str, world_id: str | None) -> None:
    with db.read() as conn:
        lines = _lines(conn, id)
    found = None
    if lines:
        told = [{"by": r["name"] or r["handle"], "words": r["text"]} for r in lines]
        for _ in range(TRIES):
            found = (await ask.talk(told, ai.Ctx("ask", None, world_id))).value
            if found is not None:
                break
    if found is None:  # nobody's words are lost: each gets their own, as they said them
        found = {"summary": "", "keep": []}
        for person in dict.fromkeys(r["user_id"] for r in lines):
            own = [n for n, r in enumerate(lines) if r["user_id"] == person]
            found["keep"].append({"lines": own, "about": "", "line": "", "starter": ""})
    with db.write() as conn:
        tape = conn.execute("SELECT * FROM call_tape WHERE id = ?", (id,)).fetchone()
        if tape is None or [r["id"] for r in _lines(conn, id)] != [r["id"] for r in lines]:
            return  # someone took their yes back meanwhile: it is still due, without them
        for one in found["keep"]:
            who = lines[one["lines"][0]]["user_id"]
            words = " ".join(lines[n]["text"] for n in one["lines"])[: memories.TEXT_MAX]
            _pick(conn, id, who, words, one["about"], one["line"], one["starter"])
        # The rest of what each one said can be kept too, so that Ask Koodu can search it.
        picked = {n for one in found["keep"] for n in one["lines"]}
        for who in dict.fromkeys(r["user_id"] for r in lines):
            own = [r["text"] for n, r in enumerate(lines) if r["user_id"] == who]
            left = [
                r["text"] for n, r in enumerate(lines) if r["user_id"] == who and n not in picked
            ]
            if len(" ".join(left).split()) < LEAST_REST and len(left) < len(own):
                continue
            for words in _pages(left):
                _pick(conn, id, who, words, rest=1)
        conn.execute("DELETE FROM call_line WHERE tape_id = ?", (id,))
        if lines:
            conn.execute(
                "UPDATE call_tape SET state = 'ready', summary = ? WHERE id = ?",
                (found["summary"], id),
            )
        else:
            conn.execute("DELETE FROM call_tape WHERE id = ?", (id,))
        stream.hint({r["user_id"] for r in lines}, "tape", tape["group_id"])


def _pick(conn: Conn, tape_id, user_id, words, about="", line="", starter="", rest=0) -> None:
    conn.execute(
        "INSERT INTO call_note(id, tape_id, user_id, about, line, words, starter, rest)"
        " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        (new_id(), tape_id, user_id, about, line, words, starter, rest),
    )


def _pages(said: list[str]) -> list[str]:
    """As few echoes as the length of one allows."""
    out: list[str] = []
    for text in said:
        if out and len(out[-1]) + len(text) < memories.TEXT_MAX:
            out[-1] += " " + text
        elif text:
            out.append(text[: memories.TEXT_MAX])
    return out


_writing: dict[str | None, asyncio.Task] = {}


async def look(conn: Conn, now) -> list:
    """Every tick: end what is over, forget what is old, and start writing what is due."""
    world_id = conn.world_id
    old = clock.iso(clock.now(world_id) - KEPT_FOR)
    of_world = "group_id IN (SELECT id FROM grp WHERE world_id IS ?)"
    with conn.tx():
        for group in conn.execute(
            "SELECT g.id, g.world_id, g.tz FROM call_tape t JOIN grp g ON g.id = t.group_id"
            " WHERE t.state = 'on' AND g.world_id IS ?",
            (world_id,),
        ).fetchall():
            tend(conn, group)
        conn.execute(f"DELETE FROM call_tape WHERE stopped_at < ? AND {of_world}", (old, world_id))
    task, loop = _writing.get(world_id), asyncio.get_running_loop()
    busy = task is not None and not task.done() and task.get_loop() is loop
    if not busy and _due(conn, world_id):
        task = loop.create_task(write_all(world_id))
        _writing[world_id] = task
        task.add_done_callback(lambda _: _writing.pop(world_id, None))
    return []


async def _nothing(conn: Conn, payload: dict) -> None:
    """No job is ever planned."""


jobs = [Job("call_tape", look, _nothing)]


# --- afterwards -------------------------------------------------------------------------


def _take_back(conn: Conn, tape_id: str, user_id: str) -> None:
    conn.execute("DELETE FROM call_yes WHERE tape_id = ? AND user_id = ?", (tape_id, user_id))
    if not _said_yes(conn, tape_id):
        conn.execute("DELETE FROM call_tape WHERE id = ?", (tape_id,))


@router.get("/groups/{g}/call/notes")
def notes(g: str, user: User = Depends(current_user)):
    """The recorded calls I was in that still wait for me, newest first: the summary, and what
    was picked out of my own words. Nothing says whether the others have looked."""
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        hidden = policy.hidden(conn, user.id)
        out = []
        for tape in conn.execute(
            "SELECT t.* FROM call_tape t JOIN call_yes y ON y.tape_id = t.id AND y.user_id = ?"
            " WHERE t.group_id = ? AND t.state != 'on' AND y.seen = 0 ORDER BY t.started_at DESC",
            (user.id, g),
        ).fetchall():
            mine = conn.execute(
                "SELECT id, about, line, words, rest FROM call_note WHERE tape_id = ?"
                " AND user_id = ? ORDER BY rowid",
                (tape["id"], user.id),
            ).fetchall()
            out.append(
                {
                    "id": tape["id"],
                    "ready": tape["state"] == "ready",
                    "at": tape["started_at"],
                    "summary": "" if hidden & _said_yes(conn, tape["id"]) else tape["summary"],
                    "source": tape["source"],
                    "notes": [dict(r) for r in mine],
                }
            )
    return {"calls": out}


def _note(conn: Conn, user: User, g: str, id: str):
    policy.require_group(conn, user.id, g)
    note = conn.execute(
        "SELECT n.*, t.started_at, t.source FROM call_note n JOIN call_tape t ON t.id = n.tape_id"
        " WHERE n.id = ? AND n.user_id = ? AND t.group_id = ?",
        (id, user.id, g),
    ).fetchone()
    if note is None:
        raise ApiError(404)
    return note


class Keep(BaseModel):
    words: str = Field(min_length=1, max_length=memories.TEXT_MAX)
    # Who may open it, and find it with Ask Koodu: those recorded in the call, or everyone.
    to: Literal["call", "courtyard"] = "call"


@router.post("/groups/{g}/call/notes/{id}/keep")
def keep(g: str, id: str, body: Keep, user: User = Depends(current_user)):
    """It becomes an echo of mine, from the day of the call. Who may open it can be changed
    later, as with any echo."""
    said = body.words.strip()
    if not said:
        raise ApiError(400)
    with db.write() as conn:
        note = _note(conn, user, g, id)
        limits.take(conn, "memory", user.id)
        same = said == note["words"]  # what was written about other words is not kept
        others = _said_yes(conn, note["tape_id"]) - {user.id} - policy.hidden(conn, user.id)
        others &= policy.active_members(conn, g)
        seen_by = "group" if body.to == "courtyard" else "selected" if others else "private"
        memory = new_id()
        conn.execute(
            "INSERT INTO memory(id, client_id, author_id, group_id, kind, lang, text, title,"
            " summary, source, state, visibility, created_at)"
            " VALUES (?, ?, ?, ?, 'text', ?, ?, ?, ?, ?, 'ready', ?, ?)",
            (
                memory,
                id,
                user.id,
                g,
                ask.tongue(said, user.voice_lang, user.lang) or user.lang,
                said,
                note["about"],
                note["line"] if same else "",
                note["source"],
                seen_by,
                note["started_at"],
            ),
        )
        conn.execute(
            "INSERT INTO call_echo(memory_id, tape_id, starter) VALUES (?, ?, ?)",
            (memory, note["tape_id"], note["starter"] if same else ""),
        )
        conn.execute("DELETE FROM call_note WHERE id = ?", (id,))
        if seen_by == "group":
            memories.shared(conn, store.find(conn, user.id, memory))
        elif seen_by == "selected":
            conn.executemany(
                "INSERT INTO memory_to(memory_id, user_id) VALUES (?, ?)",
                [(memory, person) for person in others],
            )
            stream.hint(others, "plant", g)
    scheduler.wake(clock.real_now())  # Ask Koodu reads it now
    return {"memory": memory}


@router.delete("/groups/{g}/call/notes/{id}", status_code=204)
def drop(g: str, id: str, user: User = Depends(current_user)) -> None:
    with db.write() as conn:
        _note(conn, user, g, id)
        conn.execute("DELETE FROM call_note WHERE id = ?", (id,))


def _agreed_to(conn: Conn, user: User, g: str, id: str) -> None:
    policy.require_group(conn, user.id, g)
    if (
        user.id not in _said_yes(conn, id)
        or not conn.execute(
            "SELECT 1 FROM call_tape WHERE id = ? AND group_id = ?", (id, g)
        ).fetchone()
    ):
        raise ApiError(404)


@router.post("/groups/{g}/call/tape/{id}/seen", status_code=204)
def seen(g: str, id: str, user: User = Depends(current_user)) -> None:
    """I am done with it: what I did not keep goes. With the last person the rest goes too."""
    with db.write() as conn:
        _agreed_to(conn, user, g, id)
        conn.execute("DELETE FROM call_note WHERE tape_id = ? AND user_id = ?", (id, user.id))
        conn.execute(
            "UPDATE call_yes SET seen = 1 WHERE tape_id = ? AND user_id = ?", (id, user.id)
        )
        conn.execute(
            "DELETE FROM call_tape WHERE id = ?1 AND state = 'ready'"
            " AND NOT EXISTS (SELECT 1 FROM call_yes WHERE tape_id = ?1 AND seen = 0)",
            (id,),
        )


@router.delete("/groups/{g}/call/tape/{id}", status_code=204)
def take_back(g: str, id: str, user: User = Depends(current_user)) -> None:
    """All I said: my words, the echoes I kept from it, and the summary."""
    with db.read() as conn:
        _agreed_to(conn, user, g, id)
        kept = conn.execute(
            "SELECT m.id FROM memory m JOIN call_echo e ON e.memory_id = m.id"
            " WHERE e.tape_id = ? AND m.author_id = ?",
            (id, user.id),
        ).fetchall()
    for row in kept:
        memories.remove(row["id"], user)
    with db.write() as conn:
        _take_back(conn, id, user.id)


# --- something to ask next time ---------------------------------------------------------


@router.get("/groups/{g}/call/starters")
def starters(g: str, user: User = Depends(current_user)):
    """Questions that go on from what the others kept, newest first."""
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        seen = {m["id"]: m for m in store.visible(conn, user.id, g, False)}
        rows = conn.execute(
            "SELECT s.memory_id AS id, s.starter FROM call_echo s JOIN memory m ON"
            " m.id = s.memory_id WHERE m.group_id = ? AND s.starter != '' AND m.author_id != ?"
            " ORDER BY m.created_at DESC, m.rowid DESC",
            (g, user.id),
        ).fetchall()
        return [
            {"id": r["id"], "text": r["starter"], "lang": seen[r["id"]]["lang"]}
            for r in rows
            if r["id"] in seen
        ][:5]

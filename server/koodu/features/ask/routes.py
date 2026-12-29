"""HTTP routes for the family map and for questions.

The map can be corrected by anyone in the courtyard who can see that part of it. A question
and its answer are only for the person who asked; nobody is told that it was asked.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import Response
from pydantic import BaseModel, Field

from koodu import ai, clock, db, i18n, limits, policy
from koodu.ai import ask
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.ask import agent, graph, index, keeper
from koodu.features.ask.graph import Graph
from koodu.features.photos.picture import re_encode
from koodu.features.voice import audio as sound
from koodu.ids import new_id

router = APIRouter()
router.include_router(keeper.router)

QUESTION_MAX = 300
NAME_MAX = 60
REMEMBERS = 3  # earlier turns a follow-up can refer to
TURNS = 30  # in one conversation


# --- may Koodu read my echoes? --------------------------------------------------------------


class Agree(BaseModel):
    yes: bool


@router.get("/reading")
def may_read(user: User = Depends(current_user)):
    """This person's own answer; null until they have given one. No route tells another's."""
    with db.read() as conn:
        row = conn.execute("SELECT yes FROM ask_agree WHERE user_id = ?", (user.id,)).fetchone()
    return {"yes": bool(row["yes"]) if row else None}


@router.put("/reading")
def let_read(body: Agree, user: User = Depends(current_user)):
    """A trigger in schema.py takes away everything made from their echoes after a no."""
    with db.write() as conn:
        conn.execute(
            "INSERT INTO ask_agree(user_id, yes, at) VALUES (?, ?, ?)"
            " ON CONFLICT(user_id) DO UPDATE SET yes = excluded.yes, at = excluded.at",
            (user.id, int(body.yes), clock.iso(clock.now(user.world_id))),
        )
    return {"yes": body.yes}


# --- the family map -----------------------------------------------------------------------


@router.get("/groups/{g}/map")
def family_map(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        # Everyone in the courtyard is on it, also before an echo has been read.
        policy.require_group(conn, user.id, g)
        for id in sorted(policy.active_members(conn, g)):
            graph.member(conn, g, id)
    with db.read() as conn:
        seen = Graph(conn, user.id, g)
        entities = sorted(seen.entities.values(), key=lambda e: (-len(e.echoes), e.id))
        return {
            "all": [seen.brief(e.id) for e in entities if e.echoes],
            "quiet": [seen.brief(e.id) for e in entities if not e.echoes],
            "same": [{"a": seen.brief(a), "b": seen.brief(b)} for a, b in seen.maybe_same()],
            "waiting": index.waiting(conn, g, seen.echoes),
            "source": _source(conn, seen),
        }


def _source(conn: Conn, seen: Graph) -> str:
    """ "fake" when any of what is shown was not made by the real AI."""
    rows = conn.execute(
        "SELECT d.memory_id AS id FROM ask_done d JOIN memory m ON m.id = d.memory_id"
        " WHERE m.group_id = ? AND d.source = 'fake'",
        (seen.group_id,),
    )
    return "fake" if any(row["id"] in seen.echoes for row in rows) else "sarvam"


def _open(conn: Conn, user_id: str, id: str) -> Graph:
    row = conn.execute("SELECT group_id FROM ask_entity WHERE id = ?", (id,)).fetchone()
    if row is None:
        raise ApiError(404)
    seen = Graph(conn, user_id, row["group_id"])
    seen.need(id)
    return seen


def _shape(conn: Conn, seen: Graph, id: str) -> dict:
    entity = seen.need(id)
    facts = seen.about(entity.id)
    rows = [
        e
        for e in seen.echoes.values()
        if e["id"] in entity.echoes or e["author_id"] == entity.user_id
    ]
    rows = [e for e in rows if entity.user_id or e["id"] not in {f.memory_id for f in facts}]
    rows.sort(key=lambda e: e["created_at"], reverse=True)
    own = entity.user_id
    return seen.brief(entity.id) | {
        "group_id": seen.group_id,
        "called": list(entity.names),
        "facts": [seen.line(f) for f in facts],
        # Someone in the courtyard has the stories they told, and those that others told of them.
        "told": [seen.echo(e["id"]) for e in rows if own and e["author_id"] == own],
        "also": [seen.echo(e["id"]) for e in rows if not own or e["author_id"] != own],
        "joined": [one | {"name": _own_name(conn, seen, one["id"])} for one in entity.parts],
        "source": _source(conn, seen),
    }


def _own_name(conn: Conn, seen: Graph, id: str) -> str:
    """What a joined name is called in the echoes this person can see."""
    rows = conn.execute("SELECT memory_id, name FROM ask_mention WHERE entity_id = ?", (id,))
    names = [r["name"] for r in rows if r["memory_id"] in seen.echoes and r["name"]]
    return names[0] if names else ""


@router.get("/map/{id}")
def one(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return _shape(conn, _open(conn, user.id, id), id)


class Name(BaseModel):
    name: str = Field(max_length=NAME_MAX)


@router.patch("/map/{id}")
def rename(id: str, body: Name, user: User = Depends(current_user)):
    """An empty name goes back to the one from the echoes."""
    with db.write() as conn:
        entity = _open(conn, user.id, id).need(id)
        if entity.user_id:
            raise ApiError(400)  # people in the courtyard choose their own name
        conn.execute(
            "UPDATE ask_entity SET name = ? WHERE id = ?", (" ".join(body.name.split()), entity.id)
        )
        return _shape(conn, _open(conn, user.id, id), id)


class Other(BaseModel):
    other: str = Field(max_length=64)


@router.post("/map/{id}/same")
def same(id: str, body: Other, user: User = Depends(current_user)):
    with db.write() as conn:
        into = graph.join(conn, _open(conn, user.id, id), id, body.other)
        return _shape(conn, _open(conn, user.id, into), into)


@router.post("/map/{id}/apart", status_code=204)
def apart(id: str, body: Other, user: User = Depends(current_user)):
    """ "No, these are two people": it is not asked again."""
    with db.write() as conn:
        seen = _open(conn, user.id, id)
        one, other = seen.need(id), seen.need(body.other)
        if one.id == other.id:
            raise ApiError(400)
        graph.keep_apart(conn, one.id, other.id)


@router.post("/map/{id}/part", status_code=204)
def part(id: str, user: User = Depends(current_user)):
    """Undo a join. `id` is the name that was joined."""
    with db.write() as conn:
        graph.part(conn, _open(conn, user.id, id), id)


class Removed(BaseModel):
    removed: bool


@router.patch("/facts/{id}", status_code=204)
def wrong(id: str, body: Removed, user: User = Depends(current_user)):
    """ "That is not right". The echo itself is never changed."""
    with db.write() as conn:
        row = conn.execute(
            "SELECT f.id, f.memory_id, m.group_id FROM ask_fact f JOIN memory m"
            " ON m.id = f.memory_id WHERE f.id = ?",
            (id,),
        ).fetchone()
        seen = Graph(conn, user.id, row["group_id"]) if row else None
        if seen is None or row["memory_id"] not in seen.echoes:
            raise ApiError(404)
        graph.take_away(conn, seen, id, body.removed)


# --- questions ------------------------------------------------------------------------------


def _thread(conn: Conn, user_id: str, id: str):
    row = conn.execute(
        "SELECT * FROM ask_thread WHERE id = ? AND user_id = ?", (id, user_id)
    ).fetchone()
    if row is None:
        raise ApiError(404)
    return row


def _turns(conn: Conn, seen: Graph, thread_id: str) -> list[dict]:
    """An answer is shown only while its reader may open every echo that was read for it."""
    out = []
    speaks = conn.execute(
        "SELECT lang, voice_lang FROM app_user WHERE id = ?", (seen.user_id,)
    ).fetchone()
    for row in conn.execute(
        "SELECT * FROM ask_turn WHERE thread_id = ? ORDER BY created_at, rowid", (thread_id,)
    ).fetchall():
        used = conn.execute(
            "SELECT memory_id, cited FROM ask_turn_source WHERE turn_id = ? ORDER BY n",
            (row["id"],),
        ).fetchall()
        one = {"id": row["id"], "question": row["question"], "at": row["created_at"]}
        one["sent"] = keeper.sent(conn, seen, row["id"])
        one["photo"] = json.loads(row["photo_json"])["shows"] if row["photo_json"] else None
        if row["state"] == "gone" or any(u["memory_id"] not in seen.echoes for u in used):
            gone = {"state": "gone", "answer": "", "source": row["source"]}
            out.append(one | gone | {"echoes": [], "steps": []})
            continue
        steps = json.loads(row["steps_json"])
        # The lines on related echoes are kept with the steps, which go when an echo does.
        lines = {
            id: line
            for step in steps
            if step["do"] == "related"
            for id, line in zip(step["found"], step["lines"], strict=True)
        }
        lang = ask.tongue(
            row["answer"] or " ".join(lines.values()).strip() or row["question"], *speaks
        )
        out.append(
            one
            | {
                "state": row["state"],
                "answer": row["answer"],
                "say": row["answer"] or _near(lines, lang),
                "near": bool(lines),
                "lang": lang,
                "source": row["source"],
                "echoes": [
                    seen.echo(u["memory_id"]) | {"line": lines.get(u["memory_id"], "")}
                    for u in used
                    if u["cited"]
                ],
                "steps": [_step(seen, step) for step in steps],
            }
        )
    return out


def _near(lines: dict[str, str], lang: str) -> str:
    """What is read aloud when there is no answer but related echoes: first that it is not one."""
    if not lines:
        return ""
    lead = [i18n.text(lang or "en", f"ask.near_{part}") for part in ("title", "text")]
    return " ".join([f"{lead[0]}.", lead[1], *filter(None, lines.values())])


def _step(seen: Graph, step: dict) -> dict:
    out = {"do": step["do"], "words": step.get("words", "")}
    out["found"] = [
        {k: v for k, v in seen.echo(id).items() if k in ("id", "open", "title", "author", "reply")}
        for id in step["found"]
    ]
    who = seen.root.get(step.get("entity", ""))
    out["who"] = seen.brief(who) if who in seen.entities else None
    return out


class Question(BaseModel):
    question: str = Field(min_length=1, max_length=QUESTION_MAX)
    thread: str | None = Field(None, max_length=64)


@router.post("/groups/{g}/ask")
async def put(g: str, body: Question, user: User = Depends(current_user)):
    return await _put(g, body.question, body.thread, user)


@router.post("/groups/{g}/ask/photo")
async def put_photo(
    g: str,
    question: str = Form(min_length=1, max_length=QUESTION_MAX),
    thread: str | None = Form(None, max_length=64),
    file: UploadFile = File(),
    user: User = Depends(current_user),
):
    """A question about a photo. The photo is looked at once and not kept: what stays is a
    line on what was seen in it, which only the person who asked can read."""
    with db.write() as conn:  # refuse before the picture is worked on
        policy.require_group(conn, user.id, g)
        limits.take(conn, "ask_ai", user.id)
    picture = await run_in_threadpool(re_encode, file.file)
    seen = await ask.look(picture, ai.Ctx("ask", user.id, user.world_id))
    if seen.value is None:
        raise ApiError(503)
    return await _put(g, question, thread, user, seen.value)


@router.post("/groups/{g}/ask/heard")
async def heard(g: str, audio: UploadFile = File(), user: User = Depends(current_user)):
    """A spoken question, written down. It is asked with a second call, so the person sees
    what was heard. The sound is not kept."""
    with db.write() as conn:
        seen = Graph(conn, user.id, g)
        limits.take(conn, "ask_ai", user.id)
    clip = await run_in_threadpool(sound.read, audio.file)
    names = [
        name
        for one in sorted(seen.entities.values(), key=lambda e: (-len(e.echoes), e.id))
        if one.kind in ("person", "place")
        for name in (one.member or one.given, *one.names)
        if name
    ]
    found = await ask.hear(clip[0], names, ai.Ctx("ask", user.id, user.world_id))
    if not found.value:
        raise ApiError(503)
    return {"text": found.value[:QUESTION_MAX], "source": found.source}


async def _put(g: str, asked: str, thread: str | None, user: User, photo: dict | None = None):
    question = " ".join(asked.split())
    if not question:
        raise ApiError(400)
    with db.write() as conn:
        seen = Graph(conn, user.id, g)
        if photo is None:  # else it was counted with the photo
            limits.take(conn, "ask_ai", user.id)
        earlier = []
        if thread:
            if _thread(conn, user.id, thread)["group_id"] != g:
                raise ApiError(404)
            earlier = _turns(conn, seen, thread)
            if len(earlier) >= TURNS:
                raise ApiError(400)
        before = _last_photo(conn, thread) if thread else None
    told = [t for t in earlier if t["state"] == "found"][-REMEMBERS:]
    asker = agent.Asker(
        seen,
        ai.Ctx("ask", user.id, user.world_id),
        [{"asked": t["question"], "answered": t["answer"]} for t in told],
        [e["id"] for e in told[-1]["echoes"]] if told and photo is None else [],
        photo or before,
        user.tz,
    )
    out = await agent.run(asker, question)
    with db.write() as conn:
        now = Graph(conn, user.id, g)
        # Something read for this answer may have changed or gone while it was being made.
        if any(id not in now.echoes or now.text(id) != seen.text(id) for id in out.read):
            out = agent.Outcome("gone", "", out.source, [], [], [])
        at = clock.iso(clock.now(user.world_id))
        if thread:
            _thread(conn, user.id, thread)
        else:
            thread = new_id()
            conn.execute(
                "INSERT INTO ask_thread(id, user_id, group_id, created_at) VALUES (?, ?, ?, ?)",
                (thread, user.id, g, at),
            )
        turn = new_id()
        conn.execute(
            "INSERT INTO ask_turn(id, thread_id, question, answer, state, source, steps_json,"
            " photo_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                turn,
                thread,
                question,
                out.answer,
                out.state,
                out.source,
                json.dumps(out.steps, ensure_ascii=False),
                json.dumps(photo, ensure_ascii=False) if photo else None,
                at,
            ),
        )
        conn.executemany(
            "INSERT INTO ask_turn_source(turn_id, memory_id, n, cited) VALUES (?, ?, ?, ?)",
            [
                (
                    turn,
                    id,
                    out.cited.index(id) if id in out.cited else 100 + n,
                    int(id in out.cited),
                )
                for n, id in enumerate(out.read)
            ],
        )
        return {"id": thread, "group_id": g, "turns": _turns(conn, now, thread)}


def _last_photo(conn: Conn, thread: str) -> dict | None:
    """The photo of the turn just before, which "it" may still mean."""
    row = conn.execute(
        "SELECT photo_json FROM ask_turn WHERE thread_id = ? ORDER BY created_at DESC, rowid DESC"
        " LIMIT 1",
        (thread,),
    ).fetchone()
    return json.loads(row["photo_json"]) if row and row["photo_json"] else None


@router.get("/ask/{id}/{turn}/audio")
async def aloud(id: str, turn: str, user: User = Depends(current_user)):
    """An answer read aloud. 404 when there is no voice for it: the browser's own may read it."""
    with db.write() as conn:
        thread = _thread(conn, user.id, id)
        turns = _turns(conn, Graph(conn, user.id, thread["group_id"]), id)
        one = next((t for t in turns if t["id"] == turn and t.get("say")), None)
        if one is None:
            raise ApiError(404)
        limits.take(conn, "ask_ai", user.id)
    said = await ask.say(one["say"], one["lang"], ai.Ctx("ask", user.id, user.world_id))
    if said.value is None:
        raise ApiError(404)
    return Response(said.value, media_type="audio/wav", headers={"Cache-Control": "no-store"})


@router.get("/groups/{g}/ask")
def mine(g: str, user: User = Depends(current_user)):
    """This person's own conversations, newest first."""
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        rows = conn.execute(
            "SELECT t.id, t.created_at AS at, (SELECT question FROM ask_turn WHERE thread_id = t.id"
            " ORDER BY created_at, rowid LIMIT 1) AS question FROM ask_thread t"
            " WHERE t.user_id = ? AND t.group_id = ? ORDER BY t.created_at DESC, t.rowid DESC"
            " LIMIT 30",
            (user.id, g),
        )
        return [dict(row) for row in rows]


@router.get("/ask/{id}")
def again(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        thread = _thread(conn, user.id, id)
        seen = Graph(conn, user.id, thread["group_id"])
        return {"id": id, "group_id": seen.group_id, "turns": _turns(conn, seen, id)}


@router.delete("/ask/{id}", status_code=204)
def forget(id: str, user: User = Depends(current_user)):
    with db.write() as conn:
        _thread(conn, user.id, id)
        conn.execute("DELETE FROM ask_thread WHERE id = ?", (id,))

"""HTTP routes for the family map and for questions.

The map can be corrected by anyone in the courtyard who can see that part of it. A question
and its answer are only for the person who asked; nobody is told that it was asked.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from koodu import ai, clock, db, limits, policy
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.ask import agent, graph, index
from koodu.features.ask.graph import Graph
from koodu.ids import new_id

router = APIRouter()

QUESTION_MAX = 300
NAME_MAX = 60
REMEMBERS = 3  # earlier turns a follow-up can refer to
TURNS = 30  # in one conversation


# --- the family map -----------------------------------------------------------------------


@router.get("/groups/{g}/map")
def family_map(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        seen = Graph(conn, user.id, g)
        entities = sorted(seen.entities.values(), key=lambda e: (-len(e.echoes), e.id))
        links = {}
        for fact in seen.facts:
            if fact.b:
                pair = tuple(sorted((fact.a, fact.b)))
                links[pair] = links.get(pair, 0) + 1
        return {
            "all": [seen.brief(e.id) for e in entities if e.echoes],
            "quiet": [seen.brief(e.id) for e in entities if not e.echoes],
            "links": [{"a": a, "b": b, "n": n} for (a, b), n in links.items()],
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
    told = {f.memory_id for f in facts}
    return seen.brief(entity.id) | {
        "group_id": seen.group_id,
        "called": list(entity.names),
        "facts": [seen.line(f) for f in facts],
        "also": [seen.echo(e) for e in sorted(entity.echoes - told)],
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
        if row is None or row["memory_id"] not in Graph(conn, user.id, row["group_id"]).echoes:
            raise ApiError(404)
        conn.execute("UPDATE ask_fact SET removed = ? WHERE id = ?", (int(body.removed), id))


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
    for row in conn.execute(
        "SELECT * FROM ask_turn WHERE thread_id = ? ORDER BY created_at, rowid", (thread_id,)
    ).fetchall():
        used = conn.execute(
            "SELECT memory_id, cited FROM ask_turn_source WHERE turn_id = ? ORDER BY n",
            (row["id"],),
        ).fetchall()
        one = {"id": row["id"], "question": row["question"], "at": row["created_at"]}
        if row["state"] == "gone" or any(u["memory_id"] not in seen.echoes for u in used):
            gone = {"state": "gone", "answer": "", "source": row["source"]}
            out.append(one | gone | {"echoes": [], "steps": []})
            continue
        out.append(
            one
            | {
                "state": row["state"],
                "answer": row["answer"],
                "source": row["source"],
                "echoes": [seen.echo(u["memory_id"]) for u in used if u["cited"]],
                "steps": [_step(seen, step) for step in json.loads(row["steps_json"])],
            }
        )
    return out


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
    question = " ".join(body.question.split())
    if not question:
        raise ApiError(400)
    with db.write() as conn:
        seen = Graph(conn, user.id, g)
        limits.take(conn, "ask_ai", user.id)
        earlier = []
        if body.thread:
            if _thread(conn, user.id, body.thread)["group_id"] != g:
                raise ApiError(404)
            earlier = _turns(conn, seen, body.thread)
            if len(earlier) >= TURNS:
                raise ApiError(400)
    told = [t for t in earlier if t["state"] == "found"][-REMEMBERS:]
    asker = agent.Asker(
        seen,
        ai.Ctx("ask", user.id, user.world_id),
        [{"asked": t["question"], "answered": t["answer"]} for t in told],
        [e["id"] for e in told[-1]["echoes"]] if told else [],
    )
    out = await agent.run(asker, question)
    with db.write() as conn:
        now = Graph(conn, user.id, g)
        # Something read for this answer may have changed or gone while it was being made.
        if any(id not in now.echoes or now.text(id) != seen.text(id) for id in out.read):
            out = agent.Outcome("gone", "", out.source, [], [], [])
        at = clock.iso(clock.now(user.world_id))
        thread = body.thread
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
            " created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                turn,
                thread,
                question,
                out.answer,
                out.state,
                out.source,
                json.dumps(out.steps, ensure_ascii=False),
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

"""The story keeper: when nobody has told something yet, it works out who may know, and puts
the question to them.

It only ever drafts. The person who asked reads the question, changes it if they like, and
sends it. It reaches one person, who may answer with an echo like any other, choose who sees
it, or set the question aside. Whoever asked is not told which: they see the echo if it is
told and open to them, and otherwise nothing. Nobody is reminded.
"""

from __future__ import annotations

from collections import Counter

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field

from koodu import ai, clock, db, limits, policy, stream
from koodu import words as registered
from koodu.ai import ask, words
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.ask.graph import Graph
from koodu.ids import new_id
from koodu.languages import LANGUAGES

router = APIRouter()

TEXT_MAX = 300  # a question kept with an echo is no longer
MOST_FACTS, QUOTE_MAX = 6, 160  # for each person, shown to the model
OPEN_AT_ONCE = 3  # from one person to another


# --- who may know, and how to put it ----------------------------------------------------------


def people(conn: Conn, seen: Graph) -> list[dict]:
    """Everyone this person can ask, with what their echoes speak of, as the asker sees them."""
    can = policy.recipients(conn, seen.user_id, [seen.group_id])
    langs: dict[str, Counter] = {id: Counter() for id in can}
    for row in seen.echoes.values():
        if row["author_id"] in can:
            langs[row["author_id"]][row["lang"]] += 1
    out = [
        {
            "id": id,
            "name": seen.people.get(id, ""),
            "echoes": langs[id].total(),
            "lang": langs[id].most_common(1)[0][0] if langs[id] else "",
        }
        for id in can
    ]
    return sorted(out, key=lambda one: (-one["echoes"], one["name"], one["id"]))


def _knows(seen: Graph, question: str, read: list[str], can: list[dict]) -> list[list[str]]:
    """For each person, their own words that come nearest to the question."""
    wanted = words.terms(question)
    named = {
        id
        for id, one in seen.entities.items()
        if any(
            words.same(t, w)
            for t in wanted
            for w in words.split(" ".join((*one.names, one.given, one.member)))
        )
    }
    out = []
    for person in can:
        near, rest = [], []
        for fact in seen.facts:
            if seen.echoes[fact.memory_id]["author_id"] != person["id"]:
                continue
            line = fact.quote[:QUOTE_MAX]
            close = fact.a in named or fact.b in named or fact.memory_id in read
            (near if close else rest).append(line)
        out.append([*dict.fromkeys(near + rest)][:MOST_FACTS])
    return out


def _by_rules(seen: Graph, question: str, read: list[str], can: list[dict]) -> int:
    """Whoever told the echoes that came closest, else whoever has told most."""
    told = Counter(seen.echoes[id]["author_id"] for id in read if id in seen.echoes)
    best = max(range(len(can)), key=lambda n: (told[can[n]["id"]], can[n]["echoes"]))
    return best


@router.post("/ask/{id}/{turn}/keeper")
async def draft(
    id: str,
    turn: str,
    to: str | None = Query(None, max_length=64),
    user: User = Depends(current_user),
):
    """Who to ask, why, and a question in their own language. Nothing is sent. `to`: the
    asker has chosen the person, and only the wording is needed."""
    with db.write() as conn:
        row = conn.execute(
            "SELECT t.*, h.group_id FROM ask_turn t JOIN ask_thread h ON h.id = t.thread_id"
            " WHERE t.id = ? AND h.id = ? AND h.user_id = ?",
            (turn, id, user.id),
        ).fetchone()
        if row is None:
            raise ApiError(404)
        seen = Graph(conn, user.id, row["group_id"])
        everyone = people(conn, seen)
        can = [one for one in everyone if to in (None, one["id"])]
        if to and not can:
            raise ApiError(404)
        limits.take(conn, "ask_ai", user.id)
        read = [
            r["memory_id"]
            for r in conn.execute(
                "SELECT memory_id FROM ask_turn_source WHERE turn_id = ?", (turn,)
            )
            if r["memory_id"] in seen.echoes
        ]
        before = conn.execute(
            "SELECT question FROM ask_turn WHERE thread_id = ? AND rowid < ?"
            " ORDER BY rowid DESC LIMIT 2",
            (id, conn.execute("SELECT rowid FROM ask_turn WHERE id = ?", (turn,)).fetchone()[0]),
        ).fetchall()
    if not can:
        raise ApiError(400)
    question = row["question"]
    choices = [
        {"n": n, "name": one["name"], "writes": _language(one, question, user), "told": told}
        for n, (one, told) in enumerate(zip(can, _knows(seen, question, read, can), strict=True), 1)
    ]
    earlier = [b["question"] for b in reversed(before)]
    found = await ask.keeper(
        question,
        earlier,
        user.name,
        _language({"lang": ""}, question, user),
        choices,
        ai.Ctx("ask", user.id, user.world_id),
    )
    if found.value:
        best = found.value["who"] - 1
        text, why = found.value["text"], found.value["why"]
    else:
        best, text, why = _by_rules(seen, question, read, can), question, ""
    return {
        "people": [{"id": one["id"], "name": one["name"]} for one in everyone],
        "to": can[best]["id"],
        "text": text[:TEXT_MAX],
        "why": why,
        "source": found.source,
    }


def _language(person: dict, question: str, user: User) -> str:
    """What they mostly tell their echoes in; for someone who has told none, the language of
    the question."""
    code = person["lang"] or ask.tongue(question, user.lang, user.voice_lang) or user.lang
    return LANGUAGES[code].english_name


# --- sending it, and what the other person sees -------------------------------------------------


class Request(BaseModel):
    to: str = Field(max_length=64)
    text: str = Field(min_length=1, max_length=TEXT_MAX)
    turn: str | None = Field(None, max_length=64)


@router.post("/groups/{g}/requests", status_code=201)
def send(g: str, body: Request, user: User = Depends(current_user)):
    text = " ".join(body.text.split())
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        if body.to not in policy.recipients(conn, user.id, [g]):
            raise ApiError(404)
        turn = None
        if body.turn:
            turn = conn.execute(
                "SELECT t.id FROM ask_turn t JOIN ask_thread h ON h.id = t.thread_id"
                " WHERE t.id = ? AND h.user_id = ? AND h.group_id = ?",
                (body.turn, user.id, g),
            ).fetchone()
            if turn is None:
                raise ApiError(404)
        same = conn.execute(
            "SELECT id FROM ask_request WHERE from_id = ? AND to_id = ? AND group_id = ?"
            " AND text = ?",
            (user.id, body.to, g, text),
        ).fetchone()
        if same:  # one question is enough, and nothing here says what became of it
            return {"id": same["id"]}
        limits.take(conn, "ask_person", user.id)
        id = new_id()
        conn.execute(
            "INSERT INTO ask_request(id, group_id, from_id, to_id, turn_id, text, lang, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                id,
                g,
                user.id,
                body.to,
                turn["id"] if turn else None,
                text,
                ask.tongue(text, user.lang, user.voice_lang) or user.lang,
                clock.iso(clock.now(user.world_id)),
            ),
        )
        stream.hint([body.to], "plant", g)
        return {"id": id}


def _mine(conn: Conn, user_id: str) -> list:
    """Questions waiting for this person, from people they still share that courtyard with."""
    rows = conn.execute(
        "SELECT r.*, g.name AS group_name, u.name, u.handle FROM ask_request r"
        " JOIN grp g ON g.id = r.group_id JOIN app_user u ON u.id = r.from_id"
        " WHERE r.to_id = ? AND r.aside = 0"
        " ORDER BY r.created_at, r.rowid",
        (user_id,),
    ).fetchall()
    hidden = policy.hidden(conn, user_id)
    return [
        r
        for r in rows
        if r["from_id"] not in hidden
        and {user_id, r["from_id"]} <= policy.active_members(conn, r["group_id"])
    ]


@router.get("/requests")
def waiting(user: User = Depends(current_user)):
    """At most a few from each person, oldest first, so that nobody is buried in them."""
    with db.read() as conn:
        out, count = [], Counter()
        for row in _mine(conn, user.id):
            count[row["from_id"]] += 1
            if count[row["from_id"]] <= OPEN_AT_ONCE:
                out.append(
                    {
                        "id": row["id"],
                        "group_id": row["group_id"],
                        "group": row["group_name"],
                        "from": {"id": row["from_id"], "name": row["name"] or row["handle"]},
                        "text": row["text"],
                        "lang": row["lang"],
                        "at": row["created_at"],
                    }
                )
        return out


@router.delete("/requests/{id}", status_code=204)
def aside(id: str, user: User = Depends(current_user)):
    """Not this one. Whoever asked is not told."""
    with db.write() as conn:
        if id not in {row["id"] for row in _mine(conn, user.id)}:
            raise ApiError(404)
        conn.execute("UPDATE ask_request SET aside = 1 WHERE id = ?", (id,))


def sent(conn: Conn, seen: Graph, turn_id: str) -> list[dict]:
    """Whom a question was put to, and the echo told for it if the asker may open that.
    Nothing here tells a question that was set aside from one that still waits, or from an
    echo that was told but is not for the asker."""
    rows = conn.execute(
        "SELECT * FROM ask_request WHERE turn_id = ? AND from_id = ? ORDER BY created_at, rowid",
        (turn_id, seen.user_id),
    )
    can = policy.recipients(conn, seen.user_id, [seen.group_id])
    return [
        {
            "id": row["id"],
            "to": {"id": row["to_id"], "name": seen.people.get(row["to_id"], "")},
            "text": row["text"],
            "echo": seen.echo(row["memory_id"]) if row["memory_id"] in seen.echoes else None,
        }
        for row in rows
        if row["to_id"] in can
    ]


def _reader(conn: Conn, user, id: str):
    """So that it can be translated and heard like anything else that was written."""
    row = conn.execute(
        "SELECT * FROM ask_request WHERE id = ?1 AND (to_id = ?2 OR from_id = ?2)",
        (id, user.id),
    ).fetchone()
    other = row and (row["from_id"] if row["to_id"] == user.id else row["to_id"])
    if row is None or other in policy.hidden(conn, user.id):
        raise ApiError(404)
    return row["text"], row["lang"]


registered.register("request", _reader)

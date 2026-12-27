"""Throwback Detective.

The answer and the story go only to the owner, to someone who has guessed right, and to
everyone once the owner reveals them. A wrong guess is shown to nobody but the person who
made it. Koodu's clues are about what can be seen; nobody in a photo is ever identified.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends, File, Form, UploadFile
from pydantic import BaseModel, Field
from starlette.concurrency import run_in_threadpool

from koodu import ai, clock, db, events, limits, media, policy, quests, stream, tulsi, words
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.photos.picture import re_encode
from koodu.ids import new_id

router = APIRouter()

ANSWER_MAX, STORY_MAX, CLUE_MAX = 120, 600, 160
CLUES = 3


# --- who sees what ---------------------------------------------------------------------


def _game(conn: Conn, user: User, game_id: str):
    """The row, or 404. A game without its clues is still its owner's alone."""
    row = conn.execute("SELECT * FROM game WHERE id = ?", (game_id,)).fetchone()
    if row is None:
        raise ApiError(404)
    policy.require_group(conn, user.id, row["group_id"])
    if row["owner_id"] != user.id and (
        row["owner_id"] in policy.hidden(conn, user.id) or not json.loads(row["clues_json"])
    ):
        raise ApiError(404)
    return row


def _mine(conn: Conn, user: User, game_id: str) -> list:
    return conn.execute(
        "SELECT text, is_right FROM game_guess WHERE game_id = ? AND user_id = ?"
        " ORDER BY created_at, rowid",
        (game_id, user.id),
    ).fetchall()


def _knows(user: User, row, mine) -> bool:
    """May this person read the answer and the story?"""
    return row["state"] == "done" or row["owner_id"] == user.id or any(g["is_right"] for g in mine)


def _open_clues(row, mine, knows: bool) -> list[str]:
    """One clue to start with, and one more after each wrong guess of one's own."""
    clues = json.loads(row["clues_json"])
    return clues if knows else clues[: 1 + sum(1 for g in mine if not g["is_right"])]


def _shape(conn: Conn, user: User, row) -> dict:
    mine = _mine(conn, user, row["id"])
    knows = _knows(user, row, mine)
    owner = conn.execute(
        "SELECT name, handle FROM app_user WHERE id = ?", (row["owner_id"],)
    ).fetchone()
    clues = json.loads(row["clues_json"])
    out = {
        "id": row["id"],
        "group_id": row["group_id"],
        "by": owner["name"] or owner["handle"],
        "mine": row["owner_id"] == user.id,
        "state": row["state"],
        "created_at": row["created_at"],
        "lang": row["lang"],
        "clue_lang": row["lang"] if row["source"] == "own" else "en",
        "source": row["source"],
        "clues": _open_clues(row, mine, knows),
        "clue_count": len(clues),
        "solved": any(g["is_right"] for g in mine),
        "tries": [g["text"] for g in mine if not g["is_right"]],
    }
    if knows:
        shown = policy.active_members(conn, row["group_id"]) - policy.hidden(conn, user.id)
        out |= {
            "answer": row["answer"],
            "story": row["story"],
            "right": [
                {"name": g["name"] or g["handle"], "text": g["text"]}
                for g in conn.execute(
                    "SELECT g.text, g.user_id, u.name, u.handle FROM game_guess g"
                    " JOIN app_user u ON u.id = g.user_id"
                    " WHERE g.game_id = ? AND g.is_right = 1 ORDER BY g.created_at, g.rowid",
                    (row["id"],),
                )
                if g["user_id"] in shown
            ],
        }
    if row["owner_id"] == user.id:
        out["can_edit_clues"] = row["state"] == "open" and not _guessed(conn, row["id"])
    return out


def _guessed(conn: Conn, game_id: str) -> bool:
    return (
        conn.execute("SELECT 1 FROM game_guess WHERE game_id = ? LIMIT 1", (game_id,)).fetchone()
        is not None
    )


def _hint(conn: Conn, group_id: str) -> None:
    stream.hint(policy.active_members(conn, group_id), "plant", group_id)


def _posted(conn: Conn, group_id: str, owner_id: str, game_id: str) -> None:
    """The game has its clues, so it now exists for the others."""
    events.record(conn, group_id, "game", owner_id, game_id)
    tulsi.add(conn, group_id, owner_id, "game")
    quests.did(conn, group_id, owner_id, "game")
    _hint(conn, group_id)


# --- making one ------------------------------------------------------------------------


@router.post("/games")
async def create(
    g: str = Form(),
    answer: str = Form(max_length=ANSWER_MAX),
    story: str = Form("", max_length=STORY_MAX),
    image: UploadFile = File(),
    user: User = Depends(current_user),
):
    answer, story = answer.strip(), story.strip()
    if not answer:
        raise ApiError(400)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        limits.take(conn, "game", user.id)
    data = await run_in_threadpool(re_encode, image.file)
    made = await make.clues(data, answer, ai.Ctx("describe", user.id, user.world_id))
    clues = made.value or []
    file = media.keep(data, "webp")
    game_id = new_id()
    try:
        with db.write() as conn:
            policy.require_group(conn, user.id, g)  # they may have left meanwhile
            media.own(conn, file, user.id, "image/webp")
            conn.execute(
                "INSERT INTO game(id, group_id, owner_id, file, answer, story, clues_json, lang,"
                " source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    game_id,
                    g,
                    user.id,
                    file,
                    answer,
                    story,
                    json.dumps(clues, ensure_ascii=False),
                    user.lang,
                    made.source if clues else "",
                    clock.iso(clock.now(user.world_id)),
                ),
            )
            if clues:
                _posted(conn, g, user.id, game_id)
            return _shape(conn, user, _game(conn, user, game_id))
    except BaseException:
        media.discard(file)
        raise


class Clues(BaseModel):
    clues: list[str] = Field(min_length=CLUES, max_length=CLUES)


@router.put("/games/{id}/clues")
def write_clues(id: str, body: Clues, user: User = Depends(current_user)):
    """The owner's own three, hardest first. Fixed once anybody has guessed."""
    clues = [clue.strip() for clue in body.clues]
    if any(not clue or len(clue) > CLUE_MAX for clue in clues):
        raise ApiError(400)
    with db.write() as conn:
        row = _game(conn, user, id)
        if row["owner_id"] != user.id:
            raise ApiError(404)
        if row["state"] != "open" or _guessed(conn, id):
            raise ApiError(409)
        first = not json.loads(row["clues_json"])
        conn.execute(
            "UPDATE game SET clues_json = ?, source = 'own', lang = ? WHERE id = ?",
            (json.dumps(clues, ensure_ascii=False), user.lang, id),
        )
        if first:
            _posted(conn, row["group_id"], user.id, id)
        return _shape(conn, user, _game(conn, user, id))


# --- playing ---------------------------------------------------------------------------


@router.get("/groups/{g}/games")
def games(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        hidden = policy.hidden(conn, user.id)
        rows = conn.execute(
            "SELECT * FROM game WHERE group_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 50",
            (g,),
        ).fetchall()
        return [
            _shape(conn, user, row)
            for row in rows
            if row["owner_id"] == user.id
            or (row["owner_id"] not in hidden and json.loads(row["clues_json"]))
        ]


@router.get("/games/{id}")
def game(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return _shape(conn, user, _game(conn, user, id))


@router.get("/games/{id}/image")
def image(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return media.reply(conn, _game(conn, user, id)["file"])


class Guess(BaseModel):
    text: str = Field(max_length=ANSWER_MAX)


def _may_guess(conn: Conn, user: User, id: str):
    row = _game(conn, user, id)
    if _knows(user, row, _mine(conn, user, id)):  # nothing left to guess
        raise ApiError(409)
    return row


@router.post("/games/{id}/guess")
async def guess(id: str, body: Guess, user: User = Depends(current_user)):
    text = body.text.strip()
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        answer = _may_guess(conn, user, id)["answer"]
        limits.take(conn, "guess", user.id)
    same = await make.same_answer(answer, text, ai.Ctx("gate", user.id, user.world_id))
    right = bool(same.value)
    with db.write() as conn:
        row = _may_guess(conn, user, id)
        conn.execute(
            "INSERT INTO game_guess(id, game_id, user_id, text, is_right, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (new_id(), id, user.id, text, int(right), clock.iso(clock.now(user.world_id))),
        )
        tulsi.add(conn, row["group_id"], user.id, "game", together=True)
        quests.did(conn, row["group_id"], user.id, "game")
        _hint(conn, row["group_id"])
        return {"right": right, "game": _shape(conn, user, row)}


@router.post("/games/{id}/reveal")
def reveal(id: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row = _game(conn, user, id)
        if row["owner_id"] != user.id:
            raise ApiError(404)
        if not json.loads(row["clues_json"]):
            raise ApiError(409)  # nobody has seen it yet
        if row["state"] != "done":
            conn.execute("UPDATE game SET state = 'done' WHERE id = ?", (id,))
            events.record(conn, row["group_id"], "game_done", user.id, id)
            _hint(conn, row["group_id"])
        return _shape(conn, user, _game(conn, user, id))


@router.delete("/games/{id}", status_code=204)
def remove(id: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row = _game(conn, user, id)
        if row["owner_id"] != user.id:
            raise ApiError(404)
        conn.execute("DELETE FROM event WHERE kind IN ('game', 'game_done') AND ref_id = ?", (id,))
        conn.execute("DELETE FROM game WHERE id = ?", (id,))
        media.drop(conn, row["file"])
        _hint(conn, row["group_id"])


def _words(conn: Conn, user: User, id: str) -> tuple[str, str]:
    """ "<game>": its story, once this person may read it. "<game>:<n>": an open clue."""
    game_id, _, n = id.partition(":")
    row = _game(conn, user, game_id)
    mine = _mine(conn, user, game_id)
    knows = _knows(user, row, mine)
    if not n:
        if not knows:
            raise ApiError(404)
        return row["story"], row["lang"]
    clues = _open_clues(row, mine, knows)
    if not n.isdigit() or int(n) >= len(clues):
        raise ApiError(404)
    return clues[int(n)], row["lang"] if row["source"] == "own" else "en"


words.register("game", _words)

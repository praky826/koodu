"""The courtyard: what a group says about itself, and its journal (`journal.py`) and
its timeline (`timeline.py`)."""

from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, Depends, Path, Query
from pydantic import BaseModel, Field

from koodu import clock, db, limits, policy, stream, words
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.features.courtyard import journal, timeline
from koodu.ids import new_id

router = APIRouter()

INTERESTS = (
    "family memories",
    "photography",
    "food",
    "games",
    "music",
    "technology",
    "fitness",
    "films",
    "gardening",
    "travel",
    "festivals",
    "cricket",
)
MOST = 6


class About(BaseModel):
    about: str = Field("", max_length=200)
    interests: list[str] = Field(default_factory=list, max_length=MOST)


def _about(conn, g: str) -> dict:
    row = conn.execute("SELECT * FROM group_about WHERE group_id = ?", (g,)).fetchone()
    return {
        "about": row["about"] if row else "",
        "interests": json.loads(row["interests_json"]) if row else [],
        "choices": INTERESTS,
    }


@router.get("/groups/{g}/about")
def get_about(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return _about(conn, g)


@router.put("/groups/{g}/about")
def put_about(g: str, body: About, user: User = Depends(current_user)):
    if not set(body.interests) <= set(INTERESTS):
        raise ApiError(400)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        conn.execute(
            "INSERT OR REPLACE INTO group_about(group_id, about, interests_json) VALUES (?, ?, ?)",
            (g, " ".join(body.about.split()), json.dumps(list(dict.fromkeys(body.interests)))),
        )
        stream.hint(policy.active_members(conn, g), "plant", g)
        return _about(conn, g)


@router.get("/groups/{g}/journal")
def get_journal(
    g: str,
    kind: Literal["all", "moments", "memories", "activities", "chat"] = "all",
    before: str | None = Query(None, max_length=40),
    n: int = Query(journal.PAGE, ge=1, le=journal.PAGE),
    user: User = Depends(current_user),
):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return journal.page(conn, user, g, kind, before, n)


@router.get("/groups/{g}/timeline")
def get_months(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return timeline.months(conn, user, g)


@router.get("/groups/{g}/timeline/{month}")
def get_month(
    g: str,
    month: str = Path(pattern=r"^20\d\d-(0[1-9]|1[0-2])$"),
    user: User = Depends(current_user),
):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return timeline.month(conn, user, g, month)


class Message(BaseModel):
    text: str = Field(min_length=1, max_length=500)


def _message_text(conn, user, id: str) -> tuple[str, str]:
    row = conn.execute("SELECT * FROM group_message WHERE id = ?", (id,)).fetchone()
    if row is None or row["user_id"] in policy.hidden(conn, user.id):
        raise ApiError(404)
    policy.require_group(conn, user.id, row["group_id"])
    return row["text"], row["lang"]


words.register("message", _message_text)


@router.post("/groups/{g}/messages", status_code=201)
def write(g: str, body: Message, user: User = Depends(current_user)):
    """A few words to everyone in the courtyard. Writing does not grow the plant."""
    text = body.text.strip()
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        limits.take(conn, "reply", user.id)
        message_id = new_id()
        conn.execute(
            "INSERT INTO group_message(id, group_id, user_id, text, lang, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (message_id, g, user.id, text, user.lang, clock.iso(clock.now(user.world_id))),
        )
        stream.hint(policy.active_members(conn, g), "plant", g)
        return {"id": message_id}


@router.get("/groups/{g}/messages/new")
def unread(g: str, since: str = Query("", max_length=40), user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return {"n": journal.unread(conn, user, g, since)}


@router.delete("/groups/{g}/messages/{m}", status_code=204)
def unwrite(g: str, m: str, user: User = Depends(current_user)):
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        gone = conn.execute(
            "DELETE FROM group_message WHERE id = ? AND group_id = ? AND user_id = ?",
            (m, g, user.id),
        ).rowcount
        if not gone:
            raise ApiError(404)
        stream.hint(policy.active_members(conn, g), "plant", g)

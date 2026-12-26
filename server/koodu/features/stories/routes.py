"""HTTP routes (CONTRACTS 2, T7 rows).

A viewer is only ever told about their own delivery: never a level, the other version,
or who has read, answered or loved. Lists are ordered by name, which no level changes.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StrictBool

from koodu import clock, db, limits, policy, stream
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.stories import week
from koodu.ids import new_id

router = APIRouter()

TEXT_MAX = 600
REPLY_MAX = 200
# Which levels the closer version goes to.
CLOSER = {None: set(), "closest": {"closest"}, "close": {"closest", "close"}}


def _people(conn: Conn, user: User) -> list[dict]:
    """Everyone who shares a group with you, blocks left out, with your level for them."""
    groups = conn.execute(
        "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
        (user.id,),
    ).fetchall()
    ids = policy.recipients(conn, user.id, [row["group_id"] for row in groups])
    levels = {
        row["person_id"]: row["level"]
        for row in conn.execute(
            "SELECT person_id, level FROM circle WHERE owner_id = ?", (user.id,)
        )
    }
    people = []
    for id in ids:
        row = conn.execute("SELECT name, handle FROM app_user WHERE id = ?", (id,)).fetchone()
        name = row["name"] or row["handle"]
        people.append({"person_id": id, "name": name, "level": levels.get(id, "wider")})
    return sorted(people, key=lambda p: (p["name"].casefold(), p["person_id"]))


# --- circles: yours only -------------------------------------------------------------


@router.get("/stories/circles")
def circles(user: User = Depends(current_user)):
    with db.read() as conn:
        return _people(conn, user)


class Circle(BaseModel):
    person_id: str
    level: Literal["closest", "close", "wider"]


@router.put("/stories/circles", status_code=204)
def move(body: Circle, user: User = Depends(current_user)):
    with db.write() as conn:
        if body.person_id not in {p["person_id"] for p in _people(conn, user)}:
            raise ApiError(404)
        conn.execute(
            "INSERT INTO circle(owner_id, person_id, level) VALUES (?, ?, ?)"
            " ON CONFLICT(owner_id, person_id) DO UPDATE SET level = excluded.level",
            (user.id, body.person_id, body.level),
        )


# --- this week -----------------------------------------------------------------------


def _week(conn: Conn, user: User) -> dict:
    start, question_id = week.current(user.world_id)
    hidden = policy.hidden(conn, user.id)
    mine = conn.execute(
        "SELECT text FROM story WHERE author_id = ? AND week = ? AND scope = 'all'",
        (user.id, start),
    ).fetchone()
    result = {"question_id": question_id, "answered": mine is not None}
    if mine:
        loved = conn.execute(
            "SELECT viewer_id FROM story_delivery WHERE author_id = ? AND week = ? AND loved = 1",
            (user.id, start),
        ).fetchall()
        # A total only, over both versions.
        result["mine"] = {
            "text": mine["text"],
            "loves": sum(1 for row in loved if row["viewer_id"] not in hidden),
        }

    rows = conn.execute(
        "SELECT s.id, s.author_id, s.text, s.lang, d.loved, d.seen_at, u.name, u.handle"
        " FROM story_delivery d JOIN story s ON s.id = d.story_id"
        " JOIN app_user u ON u.id = d.author_id WHERE d.viewer_id = ? AND d.week = ?",
        (user.id, start),
    ).fetchall()
    cards = []
    for row in sorted(
        rows, key=lambda r: ((r["name"] or r["handle"]).casefold(), r["author_id"])
    ):
        if row["author_id"] in hidden:
            continue
        card = {
            "id": row["id"],
            "from": {"id": row["author_id"], "name": row["name"] or row["handle"]},
            "locked": mine is None,
            "is_new": row["seen_at"] is None,
        }
        if mine:  # the words leave the server only once you have answered (R17)
            card |= {"text": row["text"], "lang": row["lang"], "loved": bool(row["loved"])}
        cards.append(card)
    result["received"] = cards
    return result


@router.get("/stories/week")
def this_week(user: User = Depends(current_user)):
    with db.read() as conn:
        result = _week(conn, user)
    # Remembered for this viewer alone: what is no longer new to them.
    unseen = [c["id"] for c in result["received"] if c["is_new"] and not c["locked"]]
    if unseen:
        with db.write() as conn:
            now = clock.iso(clock.now(user.world_id))
            conn.executemany(
                "UPDATE story_delivery SET seen_at = ? WHERE story_id = ? AND viewer_id = ?",
                [(now, id, user.id) for id in unseen],
            )
    return result


# --- writing one ---------------------------------------------------------------------


class Preview(BaseModel):
    closer_to: Literal["closest", "close"] | None = None


@router.post("/stories/preview")
def preview(body: Preview, user: User = Depends(current_user)):
    with db.read() as conn:
        people = _people(conn, user)
    levels = CLOSER[body.closer_to]
    return {
        "closer": [p["name"] for p in people if p["level"] in levels],
        "everyone": [p["name"] for p in people if p["level"] not in levels],
    }


class Story(Preview):
    text: str = Field(max_length=TEXT_MAX)
    closer_text: str | None = Field(None, max_length=TEXT_MAX)


@router.post("/stories")
def tell(body: Story, user: User = Depends(current_user)):
    text = body.text.strip()
    closer_text = (body.closer_text or "").strip()
    if not text or bool(closer_text) != bool(body.closer_to):
        raise ApiError(400)
    with db.write() as conn:
        start, _ = week.current(user.world_id)
        if conn.execute(
            "SELECT 1 FROM story WHERE author_id = ? AND week = ?", (user.id, start)
        ).fetchone():
            raise ApiError(409)
        now = clock.iso(clock.now(user.world_id))

        def save(scope: str, closer_to: str | None, words: str) -> str:
            id = new_id()
            conn.execute(
                "INSERT INTO story(id, author_id, week, scope, closer_to, text, lang, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (id, user.id, start, scope, closer_to, words, user.lang, now),
            )
            return id

        everyone = save("all", None, text)
        closer = save("closer", body.closer_to, closer_text) if closer_text else None
        levels = CLOSER[body.closer_to]
        # Who gets which is settled now; moving someone later changes the next story.
        conn.executemany(
            "INSERT INTO story_delivery(story_id, author_id, viewer_id, week) VALUES (?, ?, ?, ?)",
            [
                (closer if p["level"] in levels else everyone, user.id, p["person_id"], start)
                for p in _people(conn, user)
            ],
        )
        return _week(conn, user)


# --- love and reply: to the author only ----------------------------------------------


def _received(conn: Conn, user: User, story_id: str) -> str:
    """The author of a story delivered to you and unlocked. Anything else is 404."""
    row = conn.execute(
        "SELECT author_id FROM story_delivery WHERE story_id = ? AND viewer_id = ?",
        (story_id, user.id),
    ).fetchone()
    if row is None or not policy.can_see(conn, user.id, "story", story_id):
        raise ApiError(404)
    return row["author_id"]


class Love(BaseModel):
    on: StrictBool


@router.put("/stories/{s}/love", status_code=204)
def love(s: str, body: Love, user: User = Depends(current_user)):
    with db.write() as conn:
        _received(conn, user, s)
        conn.execute(
            "UPDATE story_delivery SET loved = ? WHERE story_id = ? AND viewer_id = ?",
            (int(body.on), s, user.id),
        )


class Reply(BaseModel):
    text: str = Field(min_length=1, max_length=REPLY_MAX)


@router.post("/stories/{s}/reply", status_code=204)
def reply(s: str, body: Reply, user: User = Depends(current_user)):
    text = body.text.strip()
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        author = _received(conn, user, s)
        limits.take(conn, "reply", user.id)
        conn.execute(
            "INSERT INTO reply(id, on_kind, on_id, sender_id, recipient_id, text, lang,"
            " created_at) VALUES (?, 'story', ?, ?, ?, ?, ?, ?)",
            (new_id(), s, user.id, author, text, user.lang, clock.iso(clock.now(user.world_id))),
        )
        stream.hint({author}, "inbox")

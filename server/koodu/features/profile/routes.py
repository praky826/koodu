"""A photo of yourself, and your own words for your people. Both are optional."""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel, Field

from koodu import db, media, people, policy, stream
from koodu.auth import User, current_user
from koodu.core import groups
from koodu.errors import ApiError
from koodu.features.photos.picture import re_encode
from koodu.ids import new_id

router = APIRouter()


def _tell(conn, user: User) -> None:
    for group_id, members in groups.circle_of(conn, user.id):
        groups.changed(members, group_id)


@router.get("/me/photo")
def mine(user: User = Depends(current_user)):
    with db.read() as conn:
        return {"photo": people.photo_url(conn, user.id)}


@router.put("/me/photo")
def put_photo(image: UploadFile = File(), user: User = Depends(current_user)):
    data = re_encode(image.file)
    file = media.keep(data, "webp")
    kept = False
    try:
        with db.write() as conn:
            old = conn.execute("SELECT file FROM avatar WHERE user_id = ?", (user.id,)).fetchone()
            media.own(conn, file, user.id, "image/webp")
            conn.execute(
                "INSERT OR REPLACE INTO avatar(user_id, file, version) VALUES (?, ?, ?)",
                (user.id, file, new_id()[:8]),
            )
            if old:
                media.drop(conn, old["file"])
            _tell(conn, user)
            out = {"photo": people.photo_url(conn, user.id)}
        kept = True
        return out
    finally:
        if not kept:
            media.discard(file)


@router.delete("/me/photo", status_code=204)
def drop_photo(user: User = Depends(current_user)):
    with db.write() as conn:
        old = conn.execute("SELECT file FROM avatar WHERE user_id = ?", (user.id,)).fetchone()
        if old:
            conn.execute("DELETE FROM avatar WHERE user_id = ?", (user.id,))
            media.drop(conn, old["file"])
            _tell(conn, user)


@router.get("/people")
def everyone(user: User = Depends(current_user)):
    """The photos of people in my courtyards, mine, and my own words for them."""
    with db.read() as conn:
        near = policy.near(conn, user.id) | {user.id}
        family, mine = people.in_family(conn, user.id), people.mine(conn, user.id)
        return {
            id: {"photo": people.photo_url(conn, id), "family": family.get(id, [])}
            | (mine.get(id, people.NOBODY) if id in family else people.NOBODY)
            for id in near
        }


def _near(conn, user: User, person: str) -> None:
    if person != user.id and person not in policy.near(conn, user.id):
        raise ApiError(404)


@router.get("/people/{person}/photo")
def photo(person: str, user: User = Depends(current_user)):
    with db.read() as conn:
        _near(conn, user, person)
        row = conn.execute("SELECT file FROM avatar WHERE user_id = ?", (person,)).fetchone()
        return media.reply(conn, row["file"] if row else None)


class Called(BaseModel):
    word: str = Field("", max_length=30)
    kin: Literal[("", *people.KIN)] | None = None  # None: as it was


@router.put("/people/{person}/called", status_code=204)
def call_them(person: str, body: Called, user: User = Depends(current_user)):
    """ "Paati", and that she is my grandmother: seen by nobody but the one who wrote it. Only
    for people in a family courtyard; an empty `kin` is "do not ask me"."""
    word = " ".join(body.word.split())
    with db.write() as conn:
        if person not in people.in_family(conn, user.id):
            raise ApiError(404)
        if body.kin is not None:
            conn.execute("INSERT OR REPLACE INTO kin VALUES (?, ?, ?)", (user.id, person, body.kin))
        conn.execute("DELETE FROM called WHERE user_id = ? AND person_id = ?", (user.id, person))
        if word:
            conn.execute("INSERT INTO called VALUES (?, ?, ?)", (user.id, person, word))
        stream.hint({user.id}, "plant")

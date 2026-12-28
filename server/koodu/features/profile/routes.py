"""A photo of yourself, and your own words for your people. Both are optional."""

from __future__ import annotations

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
    """The people in my courtyards and I: names, photos, my own words for them, and the
    courtyards we share."""
    with db.read() as conn:
        near = policy.near(conn, user.id) | {user.id}
        names: dict[str, str] = {user.id: user.person()["name"]}
        shared: dict[str, list[str]] = {}
        for row in conn.execute(
            "SELECT m.user_id, m.group_id, u.name, u.handle FROM member m"
            " JOIN app_user u ON u.id = m.user_id"
            " JOIN member mine ON mine.group_id = m.group_id AND mine.user_id = ?"
            " WHERE m.left_at IS NULL AND m.removed = 0"
            " AND mine.left_at IS NULL AND mine.removed = 0 ORDER BY m.group_id",
            (user.id,),
        ):
            names[row["user_id"]] = row["name"] or row["handle"]
            shared.setdefault(row["user_id"], []).append(row["group_id"])
        return {
            id: {
                "name": names[id],
                "photo": people.photo_url(conn, id),
                "called": people.called(conn, user.id, id),
                "groups": shared.get(id, []),
            }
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


@router.put("/people/{person}/called", status_code=204)
def call_them(person: str, body: Called, user: User = Depends(current_user)):
    """ "Paati", "Nani", "Dada": seen by nobody but the one who wrote it."""
    word = " ".join(body.word.split())
    with db.write() as conn:
        _near(conn, user, person)
        conn.execute("DELETE FROM called WHERE user_id = ? AND person_id = ?", (user.id, person))
        if word:
            conn.execute("INSERT INTO called VALUES (?, ?, ?)", (user.id, person, word))
        stream.hint({user.id}, "plant")

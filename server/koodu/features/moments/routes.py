"""Moments: photos that stay in the courtyards they were shared with.

Only the groups named in the request get one. Nothing here says who looked or reacted.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, Query, UploadFile
from pydantic import BaseModel, Field

from koodu import ai, clock, db, events, limits, media, policy, quests, stream, tulsi, words
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.moments import view
from koodu.features.photos import clip
from koodu.features.photos.picture import re_encode
from koodu.ids import new_id

router = APIRouter()

CAPTION_MAX = 200


def _text(conn, user, id: str) -> tuple[str, str]:
    row = view.require(conn, id, user.id)
    return row["caption"] or row["transcript"] or "", row["lang"]


words.register("moment", _text)


def _hint(conn: Conn, groups) -> None:
    for group_id in groups:
        stream.hint(policy.active_members(conn, group_id), "plant", group_id)


def _sent(conn: Conn, user: User, client_id: str) -> dict | None:
    row = conn.execute(
        "SELECT * FROM moment WHERE owner_id = ? AND client_id = ?", (user.id, client_id)
    ).fetchone()
    return view.card(conn, row, user.id) if row else None


async def _write_down(
    moment_id: str, sound: bytes, lang: str, seconds: float, user_id: str, world_id: str | None
) -> None:
    """The spoken words as text, once the moment is safe. Without them it is still whole."""
    result = await make.dictate(sound, lang, seconds, ai.Ctx("moment", user_id, world_id))
    if result.value is None:
        return
    with db.write() as conn:
        changed = conn.execute(
            "UPDATE moment SET transcript = ?, source = ? WHERE id = ?",
            (result.value["text"], result.source, moment_id),
        ).rowcount
        if changed:
            _hint(conn, view.groups_of(conn, moment_id))


@router.post("/moments")
def share(
    after: BackgroundTasks,
    client_id: str = Form(min_length=1, max_length=64),
    group_ids: list[str] = Form(min_length=1, max_length=50),
    caption: str | None = Form(None),
    image: UploadFile = File(),
    voice: UploadFile | None = File(None),
    voice_len: float | None = Form(None),
    user: User = Depends(current_user),
):
    caption = (caption or "").strip() or None
    if caption and len(caption) > CAPTION_MAX:
        raise ApiError(400)
    groups = list(dict.fromkeys(group_ids))
    with db.read() as conn:
        if done := _sent(conn, user, client_id):
            return done
        for group_id in groups:  # refuse before the picture is worked on
            policy.require_group(conn, user.id, group_id)
    said = clip.read(voice, voice_len) if voice else None
    data = re_encode(image.file)

    moment_id = new_id()
    kept: list[str] = []
    stored = False
    try:
        kept.append(media.keep(data, "webp"))
        if said:
            kept.append(media.keep(said[0], said[1]))
        with db.write() as conn:
            if done := _sent(conn, user, client_id):  # the same one, sent twice at once
                return done
            for group_id in groups:
                policy.require_group(conn, user.id, group_id)
            limits.take(conn, "moment", user.id)
            media.own(conn, kept[0], user.id, "image/webp")
            if said:
                media.own(conn, kept[1], user.id, said[2])
            conn.execute(
                "INSERT INTO moment(id, client_id, owner_id, file, caption, lang, voice_file,"
                " voice_len, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    moment_id,
                    client_id,
                    user.id,
                    kept[0],
                    caption,
                    user.lang,
                    kept[1] if said else None,
                    said[3] if said else None,
                    clock.iso(clock.now(user.world_id)),
                ),
            )
            for group_id in groups:
                conn.execute("INSERT INTO moment_group VALUES (?, ?)", (moment_id, group_id))
                events.record(conn, group_id, "moment", user.id, moment_id)
                tulsi.add(conn, group_id, user.id, "moment")
                quests.did(conn, group_id, user.id, "moment")
            _hint(conn, groups)
            out = view.card(conn, view.require(conn, moment_id, user.id), user.id)
        stored = True
    finally:
        if not stored:
            media.discard(*kept)
    if said:
        after.add_task(_write_down, moment_id, said[0], user.lang, said[3], user.id, user.world_id)
    return out


@router.get("/moments")
def all_moments(user: User = Depends(current_user)):
    """Every group of mine with its latest moments and how many are new to me."""
    with db.read() as conn:
        rows = conn.execute(
            "SELECT g.id, g.name FROM grp g JOIN member m ON m.group_id = g.id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (user.id,),
        ).fetchall()
        out = []
        for row in rows:
            items = view.in_group(conn, row["id"], user.id)
            new = sum(item["new"] for item in items)
            out.append({"id": row["id"], "name": row["name"], "new": new, "items": items})
        return out


@router.get("/groups/{g}/moments")
def group_moments(
    g: str, at: str | None = Query(None, max_length=64), user: User = Depends(current_user)
):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return view.in_group(conn, g, user.id, at)


@router.get("/moments/{m}")
def one(m: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return view.card(conn, view.require(conn, m, user.id), user.id)


@router.get("/moments/{m}/image")
def image(m: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return media.reply(conn, view.require(conn, m, user.id)["file"])


@router.get("/moments/{m}/voice")
def voice(m: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return media.reply(conn, view.require(conn, m, user.id)["voice_file"])


@router.post("/moments/{m}/seen", status_code=204)
def seen(m: str, user: User = Depends(current_user)):
    """Kept only so that this person's own "new" count goes down."""
    with db.write() as conn:
        view.require(conn, m, user.id)
        conn.execute("INSERT OR IGNORE INTO moment_seen VALUES (?, ?)", (m, user.id))


@router.put("/moments/{m}/react/{kind}")
def react(m: str, kind: Literal["love", "laugh"], user: User = Depends(current_user)):
    with db.write() as conn:
        row = view.require(conn, m, user.id)
        first = conn.execute(
            "INSERT OR IGNORE INTO moment_react VALUES (?, ?, ?)", (m, user.id, kind)
        ).rowcount
        groups = view.shared(conn, row, user.id)
        if first and row["owner_id"] != user.id:
            for group_id in groups:  # two people did something with each other
                tulsi.add(conn, group_id, user.id, "moment", together=True)
        if first:
            _hint(conn, groups)
        return view.card(conn, row, user.id)


@router.delete("/moments/{m}/react/{kind}")
def unreact(m: str, kind: Literal["love", "laugh"], user: User = Depends(current_user)):
    with db.write() as conn:
        row = view.require(conn, m, user.id)
        gone = conn.execute(
            "DELETE FROM moment_react WHERE moment_id = ? AND user_id = ? AND kind = ?",
            (m, user.id, kind),
        ).rowcount
        if gone:
            _hint(conn, view.shared(conn, row, user.id))
        return view.card(conn, row, user.id)


class Reply(BaseModel):
    g: str = Field(max_length=64)
    text: str = Field(min_length=1, max_length=300)


def _reply_text(conn, user, id: str) -> tuple[str, str]:
    row = conn.execute("SELECT * FROM moment_reply WHERE id = ?", (id,)).fetchone()
    if row is None or row["user_id"] in policy.hidden(conn, user.id):
        raise ApiError(404)
    view.require(conn, row["moment_id"], user.id)
    policy.require_group(conn, user.id, row["group_id"])
    return row["text"], row["lang"]


words.register("moment_reply", _reply_text)


def _in(conn: Conn, moment_id: str, g: str, user: User):
    """The moment, seen from one courtyard. Replies never cross into another one."""
    row = view.require(conn, moment_id, user.id)
    if g not in view.shared(conn, row, user.id):
        raise ApiError(404)
    return row


def _replies(conn: Conn, moment_id: str, g: str, user: User) -> list[dict]:
    hidden = policy.hidden(conn, user.id)
    rows = conn.execute(
        "SELECT r.*, u.name, u.handle FROM moment_reply r JOIN app_user u ON u.id = r.user_id"
        " WHERE r.moment_id = ? AND r.group_id = ? ORDER BY r.created_at, r.rowid",
        (moment_id, g),
    )
    return [
        {
            "id": r["id"],
            "name": r["name"] or r["handle"],
            "mine": r["user_id"] == user.id,
            "text": r["text"],
            "lang": r["lang"],
            "at": r["created_at"],
        }
        for r in rows
        if r["user_id"] not in hidden
    ]


@router.get("/moments/{m}/replies")
def replies(m: str, g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        _in(conn, m, g, user)
        return _replies(conn, m, g, user)


@router.post("/moments/{m}/replies")
def reply(m: str, body: Reply, user: User = Depends(current_user)):
    text = body.text.strip()
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        row = _in(conn, m, body.g, user)
        limits.take(conn, "reply", user.id)
        conn.execute(
            "INSERT INTO moment_reply(id, moment_id, group_id, user_id, text, lang, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (new_id(), m, body.g, user.id, text, user.lang, clock.iso(clock.now(user.world_id))),
        )
        with_someone = row["owner_id"] != user.id
        tulsi.add(conn, body.g, user.id, "moment", together=with_someone)
        _hint(conn, [body.g])
        return _replies(conn, m, body.g, user)


@router.delete("/moments/{m}/replies/{r}", status_code=204)
def unreply(m: str, r: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row = conn.execute(
            "SELECT group_id FROM moment_reply WHERE id = ? AND moment_id = ? AND user_id = ?",
            (r, m, user.id),
        ).fetchone()
        if row is None:
            raise ApiError(404)
        conn.execute("DELETE FROM moment_reply WHERE id = ?", (r,))
        _hint(conn, [row["group_id"]])


@router.delete("/moments/{m}", status_code=204)
def delete(m: str, user: User = Depends(current_user)):
    """The photo, the voice and its written words go. What the plant grew stays."""
    with db.write() as conn:
        row = conn.execute(
            "SELECT * FROM moment WHERE id = ? AND owner_id = ?", (m, user.id)
        ).fetchone()
        if row is None:
            raise ApiError(404)
        groups = view.groups_of(conn, m)
        conn.execute("UPDATE event SET ref_id = NULL WHERE kind = 'moment' AND ref_id = ?", (m,))
        conn.execute("DELETE FROM moment WHERE id = ?", (m,))
        media.drop(conn, row["file"], row["voice_file"])
        _hint(conn, groups)

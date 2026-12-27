"""HTTP routes for voice notes (UI plan v2, "Server additions").

The author is never told who has heard a note, and a person it was sent to is never
told who else was. A block either way hides a note both ways, and someone who no longer
shares a group with the author gets 404.
"""

from __future__ import annotations

import json
import math

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response

from koodu import clock, config, db, limits, policy, stream, words
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.voice import audio
from koodu.ids import new_id

router = APIRouter()

TAKES_MAX = 3
TAKE_MAX_S = 180
TITLE_MAX = 200
TO_MAX = 200
REPLY_TITLE = "Reply"


# --- lists ----------------------------------------------------------------------------


def _takes(conn: Conn, note_id: str) -> list:
    return conn.execute(
        "SELECT n, len_s FROM voice_take WHERE note_id = ? ORDER BY n", (note_id,)
    ).fetchall()


def _length(takes: list) -> int:
    return round(sum(take["len_s"] for take in takes))


def _mine(conn: Conn, user_id: str, note) -> dict:
    hidden = policy.hidden(conn, user_id)
    rows = conn.execute(
        "SELECT u.id, u.name, u.handle FROM voice_to t JOIN app_user u ON u.id = t.viewer_id"
        " WHERE t.note_id = ?",
        (note["id"],),
    )
    names = sorted(
        (r["name"] or r["handle"] for r in rows if r["id"] not in hidden), key=str.casefold
    )
    return {
        "id": note["id"],
        "title": note["title"],
        "len": _length(_takes(conn, note["id"])),
        "to": names,
        "at": note["created_at"],
    }


def _allowed(conn: Conn, user_id: str, note, near: set[str]) -> bool:
    """From someone near. A sandbox's sample note (the only kind with `text`) may also be
    from the grandparent, who has no account and so is in no group."""
    if note["author_id"] in near:
        return True
    return bool(note["text"]) and note["author_id"] not in policy.hidden(conn, user_id)


def _received(conn: Conn, note) -> dict:
    takes = _takes(conn, note["id"])
    item = {
        "id": note["id"],
        "from": {"id": note["author_id"], "name": note["name"] or note["handle"]},
        "title": note["title"],
        "len": _length(takes) or round(note["len_s"]),
        "takes": len(takes),
        "is_new": note["heard_at"] is None,
        "at": note["created_at"],
    }
    if note["text"]:
        item["text"] = note["text"]
    return item


@router.get("/voice")
def notes(user: User = Depends(current_user)):
    with db.read() as conn:
        mine = conn.execute(
            "SELECT * FROM voice_note WHERE author_id = ? ORDER BY created_at DESC, rowid DESC",
            (user.id,),
        ).fetchall()
        sent = conn.execute(
            "SELECT n.*, t.heard_at, u.name, u.handle FROM voice_to t"
            " JOIN voice_note n ON n.id = t.note_id JOIN app_user u ON u.id = n.author_id"
            " WHERE t.viewer_id = ? ORDER BY n.created_at DESC, n.rowid DESC",
            (user.id,),
        ).fetchall()
        near = policy.near(conn, user.id)
        return {
            "mine": [_mine(conn, user.id, note) for note in mine],
            "received": [
                _received(conn, note) for note in sent if _allowed(conn, user.id, note, near)
            ],
        }


# --- sending --------------------------------------------------------------------------


def _again(conn: Conn, user_id: str, client_id: str) -> dict | None:
    note = conn.execute(
        "SELECT * FROM voice_note WHERE author_id = ? AND client_id = ?", (user_id, client_id)
    ).fetchone()
    return _mine(conn, user_id, note) if note else None


def _sent_to_me(conn: Conn, user_id: str, note_id: str):
    """A note sent to this person that they may still hear. Anything else is 404."""
    note = conn.execute(
        "SELECT n.author_id, n.text FROM voice_to t JOIN voice_note n ON n.id = t.note_id"
        " WHERE t.note_id = ? AND t.viewer_id = ?",
        (note_id, user_id),
    ).fetchone()
    if note is None or not _allowed(conn, user_id, note, policy.near(conn, user_id)):
        raise ApiError(404)
    return note


def _json_list(text: str) -> list:
    try:
        value = json.loads(text)
    except (ValueError, RecursionError):
        raise ApiError(400) from None
    if not isinstance(value, list):
        raise ApiError(400)
    return value


def _lengths(text: str, takes: int) -> list[float]:
    """Seconds of each take, as the recorder measured them."""
    lengths = _json_list(text)
    if len(lengths) != takes:
        raise ApiError(400)
    for length in lengths:
        if isinstance(length, bool) or not isinstance(length, int | float):
            raise ApiError(400)
        if not (math.isfinite(length) and 0 < length <= TAKE_MAX_S):
            raise ApiError(400)
    return [float(length) for length in lengths]


def _recipients(conn: Conn, user_id: str, to: str, reply_to: str | None) -> list[str]:
    if reply_to:  # to that note's author and nobody else
        return [_sent_to_me(conn, user_id, reply_to)["author_id"]]
    wanted = _json_list(to)
    if len(wanted) > TO_MAX or not all(isinstance(id, str) for id in wanted):
        raise ApiError(400)
    # Someone blocked either way is left out without a word; a stranger does not exist.
    chosen = set(wanted) - policy.hidden(conn, user_id)
    if chosen - policy.near(conn, user_id):
        raise ApiError(404)
    if not chosen:
        raise ApiError(400)
    return sorted(chosen)


@router.post("/voice")
def send(
    client_id: str = Form(min_length=1, max_length=64),
    title: str = Form(""),
    lens: str = Form(max_length=200),
    to: str = Form("[]", max_length=20000),
    reply_to: str | None = Form(None, max_length=64),
    file: list[UploadFile] = File(),
    user: User = Depends(current_user),
):
    with db.read() as conn:
        if done := _again(conn, user.id, client_id):
            return done
        _recipients(conn, user.id, to, reply_to)  # refuse before the files are read
    title = REPLY_TITLE if reply_to else title.strip()
    if not title or len(title) > TITLE_MAX or not 1 <= len(file) <= TAKES_MAX:
        raise ApiError(400)
    lengths = _lengths(lens, len(file))
    takes = [audio.read(upload.file) for upload in file]

    files: list[str] = []
    stored = False
    try:
        for data, extension, _ in takes:
            files.append(audio.store(data, extension))
        with db.write() as conn:
            if done := _again(conn, user.id, client_id):  # the same note, sent twice at once
                return done
            people = _recipients(conn, user.id, to, reply_to)
            limits.take(conn, "voice", user.id)
            note_id = new_id()
            conn.execute(
                "INSERT INTO voice_note(id, client_id, author_id, title, reply_to, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (
                    note_id,
                    client_id,
                    user.id,
                    title,
                    reply_to or None,
                    clock.iso(clock.now(user.world_id)),
                ),
            )
            conn.executemany(
                "INSERT INTO voice_take(note_id, n, file, mime, len_s) VALUES (?, ?, ?, ?, ?)",
                [
                    (note_id, n, path, mime, length)
                    for n, (path, (_, _, mime), length) in enumerate(
                        zip(files, takes, lengths, strict=True)
                    )
                ],
            )
            conn.executemany(
                "INSERT INTO voice_to(note_id, viewer_id) VALUES (?, ?)",
                [(note_id, person) for person in people],
            )
            stream.hint(people, "inbox")
            answer = _again(conn, user.id, client_id)
        stored = True
    finally:
        if not stored:
            audio.unlink(files)
    return answer


# --- one note -------------------------------------------------------------------------


@router.get("/voice/{id}/take/{n}")
def take(id: str, n: int, user: User = Depends(current_user)):
    with db.read() as conn:
        note = conn.execute("SELECT author_id FROM voice_note WHERE id = ?", (id,)).fetchone()
        if note is None:
            raise ApiError(404)
        if note["author_id"] != user.id:
            _sent_to_me(conn, user.id, id)
        row = None
        if 0 <= n < TAKES_MAX:
            row = conn.execute(
                "SELECT file, mime FROM voice_take WHERE note_id = ? AND n = ?", (id, n)
            ).fetchone()
    if row is None:
        raise ApiError(404)
    try:
        data = (config.settings().data / row["file"]).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    headers = {"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"}
    return Response(data, media_type=row["mime"], headers=headers)


@router.post("/voice/{id}/heard", status_code=204)
def heard(id: str, user: User = Depends(current_user)):
    """Only ends `is_new` for this person."""
    with db.write() as conn:
        _sent_to_me(conn, user.id, id)
        changed = conn.execute(
            "UPDATE voice_to SET heard_at = ?"
            " WHERE note_id = ? AND viewer_id = ? AND heard_at IS NULL",
            (clock.iso(clock.now(user.world_id)), id, user.id),
        ).rowcount
        if changed:
            stream.hint({user.id}, "inbox")  # their own other screens


@router.delete("/voice/{id}", status_code=204)
def remove(id: str, user: User = Depends(current_user)):
    """Files go before the row is committed away, as in account/erase.py."""
    with db.write() as conn:
        if not conn.execute(
            "SELECT 1 FROM voice_note WHERE id = ? AND author_id = ?", (id, user.id)
        ).fetchone():
            raise ApiError(404)
        people = {
            row["viewer_id"]
            for row in conn.execute("SELECT viewer_id FROM voice_to WHERE note_id = ?", (id,))
        }
        files = [
            row["file"]
            for row in conn.execute("SELECT file FROM voice_take WHERE note_id = ?", (id,))
        ]
        conn.execute("DELETE FROM voice_note WHERE id = ?", (id,))
        stream.hint(people, "inbox")
        audio.unlink(files)


def _note_words(conn: Conn, user: User, id: str):
    """Only sample notes have words; a real one is its recording."""
    return _sent_to_me(conn, user.id, id)["text"], "en"


words.register("note", _note_words)

"""HTTP routes (CONTRACTS 2, T3 rows).

Nothing here answers who opened, skipped or reacted: the sender gets totals and replies.
"""

from __future__ import annotations

from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel, Field, StrictBool

from koodu import clock, config, db, limits, policy, scheduler, stream
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.photos import clip
from koodu.features.photos.picture import re_encode
from koodu.ids import new_id

router = APIRouter()

UNDO = timedelta(seconds=5)
OPEN_FOR = timedelta(minutes=2)
LIFE = {"instant": timedelta(hours=24), "snap": timedelta(days=7)}
CAPTION_MAX = 120


# --- sending -------------------------------------------------------------------------


def _sent(conn: Conn, owner_id: str, client_id: str) -> dict | None:
    row = conn.execute(
        "SELECT id, release_at FROM photo WHERE owner_id = ? AND client_id = ?",
        (owner_id, client_id),
    ).fetchone()
    return {"id": row["id"], "undo_until": row["release_at"]} if row else None


def _target_groups(conn: Conn, user: User, kind: str, group_id: str | None) -> list[str]:
    if kind == "snap":
        if not group_id:
            raise ApiError(400)
        policy.require_group(conn, user.id, group_id)
        return [group_id]
    rows = conn.execute(
        "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
        (user.id,),
    )
    return [row["group_id"] for row in rows]


@router.post("/photos")
def send(
    client_id: str = Form(min_length=1, max_length=64),
    kind: str = Form(),
    group_id: str | None = Form(None),
    caption: str | None = Form(None),
    no_reuse: bool = Form(False),
    file: UploadFile = File(),
    voice: UploadFile | None = File(None),
    voice_len: float | None = Form(None),
    user: User = Depends(current_user),
):
    if kind not in LIFE:
        raise ApiError(400)
    caption = (caption or "").strip() or None
    if caption and len(caption) > CAPTION_MAX:
        raise ApiError(400)
    with db.read() as conn:
        if done := _sent(conn, user.id, client_id):
            return done
        _target_groups(conn, user, kind, group_id)  # refuse before the picture is worked on
    said = clip.read(voice, voice_len) if voice else None
    data = re_encode(file.file)

    photo_id = new_id()
    relative = f"photos/{photo_id}.webp"
    target = config.settings().data / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    written = [target]
    stored = False
    try:
        if said:
            voice_file = f"voice/{photo_id}.{said[1]}"
            written.append(config.settings().data / voice_file)
            written[-1].parent.mkdir(parents=True, exist_ok=True)
            written[-1].write_bytes(said[0])
        with db.write() as conn:
            if done := _sent(conn, user.id, client_id):  # the same photo, sent twice at once
                return done
            groups = _target_groups(conn, user, kind, group_id)
            limits.take(conn, "photo", user.id)
            now = clock.now(user.world_id)
            release = now + UNDO
            conn.execute(
                "INSERT INTO photo(id, client_id, owner_id, kind, caption, caption_lang, file,"
                " no_reuse, release_at, expires_at, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    photo_id,
                    client_id,
                    user.id,
                    kind,
                    caption,
                    user.lang if caption else None,
                    relative,
                    int(no_reuse),
                    clock.iso(release),
                    clock.iso(release + LIFE[kind]),
                    clock.iso(now),
                ),
            )
            conn.executemany(
                "INSERT INTO photo_group(photo_id, group_id) VALUES (?, ?)",
                [(photo_id, gid) for gid in groups],
            )
            if said:
                conn.execute(
                    "INSERT INTO photo_voice(photo_id, file, mime, len_s) VALUES (?, ?, ?, ?)",
                    (photo_id, voice_file, said[2], said[3]),
                )
            conn.executemany(
                "INSERT INTO photo_view(photo_id, viewer_id) VALUES (?, ?)",
                [(photo_id, viewer) for viewer in policy.recipients(conn, user.id, groups)],
            )
        stored = True
    finally:
        if not stored:
            for path in written:
                path.unlink(missing_ok=True)
    # The scheduler compares wake times with real time, not a sandbox's.
    scheduler.wake(clock.now() + UNDO + timedelta(milliseconds=100))
    return {"id": photo_id, "undo_until": clock.iso(release)}


@router.delete("/photos/{p}", status_code=204)
def undo(p: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row = conn.execute(
            "SELECT file, release_at FROM photo WHERE id = ? AND owner_id = ?", (p, user.id)
        ).fetchone()
        if row is None:
            raise ApiError(404)
        if clock.iso(clock.now(user.world_id)) >= (row["release_at"] or ""):
            raise ApiError(409)
        said = conn.execute("SELECT file FROM photo_voice WHERE photo_id = ?", (p,)).fetchone()
        conn.execute("DELETE FROM photo WHERE id = ?", (p,))  # groups, views and voice rows too
    for file in (row["file"], said and said["file"]):
        if file:
            (config.settings().data / file).unlink(missing_ok=True)


# --- the pile and the Snaps screen ---------------------------------------------------

# Photos sent to this viewer that are out, not closed, and from a group they are still in.
_WAITING = """
SELECT p.id, p.kind, p.owner_id, p.created_at, v.opened_at, pg.group_id,
       u.name, u.handle
FROM photo_view v
JOIN photo p ON p.id = v.photo_id
JOIN app_user u ON u.id = p.owner_id
JOIN photo_group pg ON pg.photo_id = p.id
JOIN member m ON m.group_id = pg.group_id AND m.user_id = v.viewer_id
  AND m.left_at IS NULL AND m.removed = 0
WHERE v.viewer_id = ? AND v.gone_at IS NULL AND p.release_at <= ?
ORDER BY p.created_at, p.rowid, m.joined_at, m.rowid
"""


def _person(row, id_column: str = "owner_id") -> dict:
    return {"id": row[id_column], "name": row["name"] or row["handle"]}


def _waiting(conn: Conn, user: User, group_id: str | None):
    """One row per photo, oldest first, with whether it was opened."""
    now = clock.now(user.world_id)
    hidden = policy.hidden(conn, user.id)
    found: dict[str, object] = {}
    for row in conn.execute(_WAITING, (user.id, clock.iso(now))):
        if row["owner_id"] in hidden or (group_id and row["group_id"] != group_id):
            continue
        found.setdefault(row["id"], row)
    expiry = {
        r["photo_id"]: r["expires_at"]
        for r in conn.execute(
            "SELECT v.photo_id, p.expires_at FROM photo_view v JOIN photo p ON p.id = v.photo_id"
            " WHERE v.viewer_id = ?",
            (user.id,),
        )
    }
    for row in found.values():
        if row["opened_at"]:
            if now < clock.parse(row["opened_at"]) + OPEN_FOR:
                yield row
        elif expiry[row["id"]] > clock.iso(now):
            yield row


def _card(row) -> dict:
    return {
        "id": row["id"],
        "kind": row["kind"],
        "from": _person(row),
        "group_id": row["group_id"],
        "sent_at": row["created_at"],
    }


@router.get("/photos/pile")
def pile(group_id: str | None = None, user: User = Depends(current_user)):
    with db.read() as conn:
        if group_id:
            policy.require_group(conn, user.id, group_id)
        return [
            _card(row)
            for row in _waiting(conn, user, group_id)
            if row["kind"] == "instant" and not row["opened_at"]
        ]


def _own_sent(conn: Conn, user: User, group_id: str) -> list[dict]:
    """Your own snaps, and your instants in each group they reached.

    Totals only: never a picture or a viewer.
    """
    now = clock.iso(clock.now(user.world_id))
    rows = conn.execute(
        "SELECT p.id, p.created_at,"
        " COALESCE(SUM(r.laugh), 0) AS laughs, COALESCE(SUM(r.heart), 0) AS hearts"
        " FROM photo p JOIN photo_group pg ON pg.photo_id = p.id"
        " LEFT JOIN reaction r ON r.photo_id = p.id"
        " WHERE p.owner_id = ? AND pg.group_id = ?"
        " AND p.release_at <= ? AND p.expires_at > ? GROUP BY p.id",
        (user.id, group_id, now, now),
    )
    return [
        {
            "id": row["id"],
            "kind": "sent",
            "sent_at": row["created_at"],
            "laughs": row["laughs"],
            "hearts": row["hearts"],
        }
        for row in rows
    ]


def _elder_notes(conn: Conn, user: User, group_id: str) -> list[dict]:
    hidden = policy.hidden(conn, user.id)
    rows = conn.execute(
        "SELECT n.id, n.text, n.lang, n.created_at, n.via_user, e.name AS elder_name,"
        " u.name, u.handle, v.file AS voice FROM elder_note n"
        " LEFT JOIN elder_voice v ON v.note_id = n.id"
        " LEFT JOIN elder e ON e.id = n.elder_id"
        " LEFT JOIN app_user u ON u.id = n.via_user WHERE n.group_id = ?",
        (group_id,),
    )
    notes = []
    for row in rows:
        note = {
            "id": row["id"],
            "kind": "elder",
            "elder_name": row["elder_name"] or "",
            "text": row["text"],
            "lang": row["lang"],
            "sent_at": row["created_at"],
        }
        if row["voice"]:
            note["voice_url"] = f"/api/elder-notes/{row['id']}/voice"
        if row["via_user"] and row["via_user"] not in hidden:
            note["via"] = row["name"] or row["handle"]
        notes.append(note)
    return notes


@router.get("/groups/{g}/snaps")
def snaps(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        items = [_card(row) for row in _waiting(conn, user, g) if row["kind"] == "snap"]
        items += _own_sent(conn, user, g) + _elder_notes(conn, user, g)
    return {"items": sorted(items, key=lambda item: item["sent_at"] or "", reverse=True)}


# --- one open photo ------------------------------------------------------------------


def _viewable(conn: Conn, user: User, photo_id: str):
    """The photo as sent to this person. The sender and anyone else get 404."""
    row = conn.execute(
        "SELECT p.*, v.opened_at, v.gone_at, u.name, u.handle FROM photo_view v"
        " JOIN photo p ON p.id = v.photo_id JOIN app_user u ON u.id = p.owner_id"
        " WHERE v.photo_id = ? AND v.viewer_id = ?",
        (photo_id, user.id),
    ).fetchone()
    now = clock.now(user.world_id)
    if row is None or row["owner_id"] in policy.hidden(conn, user.id):
        raise ApiError(404)
    group = conn.execute(
        "SELECT g.name FROM photo_group pg JOIN grp g ON g.id = pg.group_id"
        " JOIN member m ON m.group_id = g.id AND m.user_id = ?"
        " AND m.left_at IS NULL AND m.removed = 0"
        " WHERE pg.photo_id = ? ORDER BY m.joined_at, m.rowid",
        (user.id, photo_id),
    ).fetchone()
    if group is None or row["release_at"] > clock.iso(now):
        raise ApiError(404)
    return row, group["name"], now


def _finished(row, now: datetime) -> bool:
    if row["gone_at"] or not row["file"]:
        return True
    if row["opened_at"]:
        return now >= clock.parse(row["opened_at"]) + OPEN_FOR
    return row["expires_at"] <= clock.iso(now)


def _open_now(conn: Conn, user: User, photo_id: str):
    """For reacting and replying: it must be open in front of this person."""
    row, _, now = _viewable(conn, user, photo_id)
    if _finished(row, now):
        raise ApiError(410)
    if not row["opened_at"]:
        raise ApiError(409)
    return row


def _refresh(user: User, kind: str) -> None:
    """The viewer's own other screens. Nobody else is told."""
    stream.hint({user.id}, "pile" if kind == "instant" else "snaps")


@router.post("/photos/{p}/open")
def open_photo(p: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row, group_name, now = _viewable(conn, user, p)
        if _finished(row, now):
            raise ApiError(410)
        opened = row["opened_at"]
        if not opened:
            opened = clock.iso(now)
            conn.execute(
                "UPDATE photo_view SET opened_at = ? WHERE photo_id = ? AND viewer_id = ?",
                (opened, p, user.id),
            )
            _refresh(user, row["kind"])
        said = conn.execute("SELECT 1 FROM photo_voice WHERE photo_id = ?", (p,)).fetchone()
    body = {
        "image_url": f"/api/photos/{p}/image",
        "caption": row["caption"],
        "caption_lang": row["caption_lang"],
        "from": _person(row),
        "group_name": group_name,
        "until": clock.iso(clock.parse(opened) + OPEN_FOR),
    }
    if said:
        body["voice_url"] = f"/api/photos/{p}/voice"
    return body


@router.get("/photos/{p}/image")
def image(p: str, user: User = Depends(current_user)):
    with db.read() as conn:
        row, _, now = _viewable(conn, user, p)
    if not row["opened_at"] or _finished(row, now):
        raise ApiError(404)
    try:
        data = (config.settings().data / row["file"]).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    return Response(data, media_type="image/webp", headers={"Cache-Control": "no-store"})


@router.get("/photos/{p}/voice")
def voice(p: str, user: User = Depends(current_user)):
    """Heard only while the picture may be seen."""
    with db.read() as conn:
        row, _, now = _viewable(conn, user, p)
        said = conn.execute(
            "SELECT file, mime FROM photo_voice WHERE photo_id = ?", (p,)
        ).fetchone()
    if said is None or not row["opened_at"] or _finished(row, now):
        raise ApiError(404)
    try:
        data = (config.settings().data / said["file"]).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    return Response(data, media_type=said["mime"], headers={"Cache-Control": "no-store"})


@router.post("/photos/{p}/close", status_code=204)
def close(p: str, user: User = Depends(current_user)):
    with db.write() as conn:
        row = conn.execute(
            "SELECT v.opened_at, v.gone_at, p.kind FROM photo_view v"
            " JOIN photo p ON p.id = v.photo_id WHERE v.photo_id = ? AND v.viewer_id = ?",
            (p, user.id),
        ).fetchone()
        if row is None:
            raise ApiError(404)
        if row["opened_at"] and not row["gone_at"]:
            conn.execute(
                "UPDATE photo_view SET gone_at = ? WHERE photo_id = ? AND viewer_id = ?",
                (clock.iso(clock.now(user.world_id)), p, user.id),
            )
            _refresh(user, row["kind"])


class Reactions(BaseModel):
    laugh: StrictBool
    heart: StrictBool


@router.put("/photos/{p}/reactions", status_code=204)
def react(p: str, body: Reactions, user: User = Depends(current_user)):
    with db.write() as conn:
        _open_now(conn, user, p)
        conn.execute(
            "INSERT INTO reaction(photo_id, user_id, laugh, heart) VALUES (?, ?, ?, ?)"
            " ON CONFLICT(photo_id, user_id) DO UPDATE SET laugh = excluded.laugh,"
            " heart = excluded.heart",
            (p, user.id, int(body.laugh), int(body.heart)),
        )


class Reply(BaseModel):
    text: str = Field(min_length=1, max_length=200)


@router.post("/photos/{p}/reply", status_code=204)
def reply(p: str, body: Reply, user: User = Depends(current_user)):
    text = body.text.strip()
    if not text:
        raise ApiError(400)
    with db.write() as conn:
        photo = _open_now(conn, user, p)
        limits.take(conn, "reply", user.id)
        conn.execute(
            "INSERT INTO reply(id, on_kind, on_id, sender_id, recipient_id, text, lang,"
            " created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (
                new_id(),
                photo["kind"],
                p,
                user.id,
                photo["owner_id"],
                text,
                user.lang,
                clock.iso(clock.now(user.world_id)),
            ),
        )
        stream.hint({photo["owner_id"]}, "inbox")


# --- replies to you ------------------------------------------------------------------


@router.get("/inbox")
def inbox(user: User = Depends(current_user)):
    with db.read() as conn:
        hidden = policy.hidden(conn, user.id)
        rows = conn.execute(
            "SELECT r.id, r.sender_id, r.text, r.lang, r.on_kind, r.created_at, u.name, u.handle,"
            " (SELECT g.name FROM photo_group pg JOIN grp g ON g.id = pg.group_id"
            "  WHERE pg.photo_id = r.on_id AND r.on_kind = 'snap') AS group_name"
            " FROM reply r JOIN app_user u ON u.id = r.sender_id"
            " WHERE r.recipient_id = ? ORDER BY r.created_at DESC, r.rowid DESC",
            (user.id,),
        ).fetchall()
    replies = []
    for row in rows:
        if row["sender_id"] in hidden:
            continue
        item = {
            "id": row["id"],
            "from": _person(row, "sender_id"),
            "text": row["text"],
            "lang": row["lang"],
            "on": row["on_kind"],
            "at": row["created_at"],
        }
        if row["group_name"]:
            item["group_name"] = row["group_name"]
        replies.append(item)
    return replies


@router.post("/inbox/read", status_code=204)
def read_inbox(user: User = Depends(current_user)):
    with db.write() as conn:
        changed = conn.execute(
            "UPDATE reply SET read_at = ? WHERE recipient_id = ? AND read_at IS NULL",
            (clock.iso(clock.now(user.world_id)), user.id),
        ).rowcount
        if changed:
            stream.hint({user.id}, "inbox")

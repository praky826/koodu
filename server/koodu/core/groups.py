"""Groups and invite links (R4)."""

from __future__ import annotations

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from koodu import (
    clock,
    config,
    db,
    limits,
    notify_queue,
    people,
    plant,
    policy,
    species,
    stream,
    tulsi,
)
from koodu.auth import User, current_user, optional_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.ids import digest, new_id, token

router = APIRouter()

INVITE_DAYS = 7
INVITE_USES = 20
WRAPPED_DAYS = 7


class NewGroup(BaseModel):
    name: str = Field(max_length=40)
    type: Literal[species.GROUP_TYPES]


def changed(user_ids, group_id: str) -> None:
    """Members or names changed. There is no stream type for that, and a hint only
    means "ask again", so the plant hint (which the group card listens to) is used."""
    stream.hint(user_ids, "plant", group_id)


def circle_of(conn: Conn, user_id: str):
    rows = conn.execute(
        "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
        (user_id,),
    ).fetchall()
    return [(r["group_id"], policy.active_members(conn, r["group_id"])) for r in rows]


def shape(conn: Conn, group, viewer: User) -> dict:
    """The `Group` shape, as this viewer sees it."""
    gid = group["id"]
    members = policy.active_members(conn, gid) - policy.hidden(conn, viewer.id)
    since = clock.iso(clock.now(group["world_id"]) - timedelta(days=WRAPPED_DAYS))
    ready = conn.execute(
        "SELECT 1 FROM wrapped w JOIN wrapped_viewer v"
        " ON v.group_id = w.group_id AND v.week_start = w.week_start"
        " WHERE w.group_id = ? AND v.user_id = ? AND w.built_at > ?",
        (gid, viewer.id, since),
    ).fetchone()
    elder = conn.execute("SELECT 1 FROM elder WHERE group_id = ?", (gid,)).fetchone()
    return {
        "id": gid,
        "name": group["name"],
        "type": group["type"],
        "count": len(members),
        "stage": plant.state(conn, gid)[0],
        "is_creator": group["creator_id"] == viewer.id,
        "wrapped_ready": ready is not None,
        "has_elder": elder is not None,
        "species": species.of(conn, gid)["species"],
    }


@router.get("/groups")
def list_groups(user: User = Depends(current_user)):
    with db.read() as conn:
        rows = conn.execute(
            "SELECT g.* FROM grp g JOIN member m ON m.group_id = g.id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (user.id,),
        ).fetchall()
        return [shape(conn, row, user) for row in rows]


@router.post("/groups")
def create_group(body: NewGroup, user: User = Depends(current_user)):
    name = body.name.strip()
    if not name:
        raise ApiError(400)
    group_id = new_id()
    now = clock.iso(clock.now(user.world_id))
    with db.write() as conn:
        conn.execute(
            "INSERT INTO grp(id, world_id, name, type, tz, creator_id, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (group_id, user.world_id, name, body.type, user.tz, user.id, now),
        )
        conn.execute(
            "INSERT INTO member(group_id, user_id, joined_at) VALUES (?, ?, ?)",
            (group_id, user.id, now),
        )
        changed({user.id}, group_id)
        row = conn.execute("SELECT * FROM grp WHERE id = ?", (group_id,)).fetchone()
        return shape(conn, row, user)


@router.get("/groups/{g}")
def get_group(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        hidden = policy.hidden(conn, user.id)
        rows = conn.execute(
            "SELECT u.id, u.name, u.handle FROM member m JOIN app_user u ON u.id = m.user_id"
            " WHERE m.group_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (g,),
        ).fetchall()
        members = [
            {
                "id": r["id"],
                "name": r["name"] or r["handle"],
                "photo": people.photo_url(conn, r["id"]),
                "called": people.called(conn, user.id, r["id"]),
            }
            for r in rows
            if r["id"] not in hidden
        ]
        return {**shape(conn, group, user), "members": members}


@router.post("/groups/{g}/invites")
def create_invite(g: str, user: User = Depends(current_user)):
    value = token()
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        limits.take(conn, "invite", user.id)
        expires = clock.iso(clock.now(group["world_id"]) + timedelta(days=INVITE_DAYS))
        conn.execute(
            "INSERT INTO invite(token_hash, group_id, created_by, expires_at, uses_left)"
            " VALUES (?, ?, ?, ?, ?)",
            (digest(value), g, user.id, expires, INVITE_USES),
        )
    return {"url": f"{config.settings().origin}/join/{value}", "expires_at": expires}


@router.delete("/groups/{g}/invites", status_code=204)
def revoke_invites(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        if group["creator_id"] != user.id:
            raise ApiError(403)
        conn.execute("UPDATE invite SET revoked = 1 WHERE group_id = ?", (g,))


def _find(conn: Conn, value: str):
    return conn.execute(
        "SELECT i.*, g.name AS group_name, g.type AS group_type, g.world_id,"
        " u.name AS inviter_name, u.handle AS inviter_handle, u.lang AS inviter_lang"
        " FROM invite i JOIN grp g ON g.id = i.group_id"
        " LEFT JOIN app_user u ON u.id = i.created_by WHERE i.token_hash = ?",
        (digest(value),),
    ).fetchone()


def _faces(conn: Conn, group_id: str) -> dict:
    """How many are inside, and three initials. Names wait until the person has joined."""
    rows = conn.execute(
        "SELECT u.name, u.handle FROM member m JOIN app_user u ON u.id = m.user_id"
        " WHERE m.group_id = ? AND m.left_at IS NULL AND m.removed = 0"
        " ORDER BY m.joined_at, m.rowid",
        (group_id,),
    ).fetchall()
    return {"count": len(rows), "initials": [(r["name"] or r["handle"])[:1] for r in rows[:3]]}


def _usable(conn: Conn, invite, user: User | None) -> bool:
    if invite is None or invite["revoked"] or invite["uses_left"] <= 0:
        return False
    if clock.parse(invite["expires_at"]) <= clock.now(invite["world_id"]):
        return False
    if user is None:
        return True
    # A sandbox link stays inside its sandbox.
    if invite["world_id"] != user.world_id or invite["created_by"] in policy.hidden(conn, user.id):
        return False
    removed = conn.execute(
        "SELECT removed FROM member WHERE group_id = ? AND user_id = ?",
        (invite["group_id"], user.id),
    ).fetchone()
    return not (removed and removed["removed"])


@router.get("/invites/{token}")
def get_invite(token: str, user: User | None = Depends(optional_user)):
    with db.read() as conn:
        invite = _find(conn, token)
        if not _usable(conn, invite, user):
            raise ApiError(404, "errors.invite")
        grown = tulsi.state(conn, invite["group_id"])
        return {
            "group_name": invite["group_name"],
            "type": invite["group_type"],
            "inviter_name": invite["inviter_name"] or invite["inviter_handle"] or "",
            "species": species.of(conn, invite["group_id"])["species"],
            "day": grown["day"],
            "stage": grown["stage"],
            **_faces(conn, invite["group_id"]),
        }


def join(value: str, user: User) -> dict:
    with db.write() as conn:
        invite = _find(conn, value)
        if invite is None:
            raise ApiError(404, "errors.invite")
        gid = invite["group_id"]
        group = conn.execute("SELECT * FROM grp WHERE id = ?", (gid,)).fetchone()
        if policy.is_member(conn, gid, user.id):
            return shape(conn, group, user)
        if not _usable(conn, invite, user):
            raise ApiError(404, "errors.invite")
        if len(policy.active_members(conn, gid)) >= policy.MAX_MEMBERS:
            raise ApiError(409, "errors.full")
        conn.execute(
            "INSERT INTO member(group_id, user_id, joined_at) VALUES (?, ?, ?)"
            " ON CONFLICT(group_id, user_id) DO UPDATE SET left_at = NULL, joined_at = ?",
            (gid, user.id, *[clock.iso(clock.now(group["world_id"]))] * 2),
        )
        conn.execute(
            "UPDATE invite SET uses_left = uses_left - 1 WHERE token_hash = ?",
            (invite["token_hash"],),
        )
        changed(policy.active_members(conn, gid), gid)
        if user.setup_done:  # someone new has no name yet: `welcome` waits for it
            welcome(conn, user.id, gid)
        return shape(conn, group, user)


def welcome(conn: Conn, user_id: str, group_id: str) -> None:
    """Tell the others that someone is here, so that somebody can ring them."""
    person = conn.execute("SELECT name, handle FROM app_user WHERE id = ?", (user_id,)).fetchone()
    group = conn.execute("SELECT name FROM grp WHERE id = ?", (group_id,)).fetchone()
    notify_queue.push(
        conn,
        "joined",
        policy.recipients(conn, user_id, [group_id]),
        group_id,
        vars={"name": person["name"] or person["handle"], "group": group["name"]},
        dedupe=f"joined:{group_id}:{user_id}",
    )


def preview(value: str) -> dict | None:
    """What a chat app may show for an invite link: no more than its page says to anyone."""
    with db.read() as conn:
        invite = _find(conn, value)
        if not _usable(conn, invite, None):
            return None
        return {
            "group": invite["group_name"],
            "name": invite["inviter_name"] or invite["inviter_handle"] or "",
            "lang": invite["inviter_lang"] or "en",
        }


@router.post("/invites/{token}/accept")
def accept_invite(token: str, user: User = Depends(current_user)):
    return join(token, user)

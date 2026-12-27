"""HTTP routes (CONTRACTS 2, T13 rows), and GET /blocks so a block can be lifted.

Nobody is told that they were blocked or reported: nothing is sent to them.
"""

from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field

from koodu import auth, clock, db, policy, stream
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.account import erase
from koodu.features.calls import pair
from koodu.ids import new_id

router = APIRouter()

REASON_MAX = 500


@router.post("/groups/{g}/leave", status_code=204)
def leave(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        erase.depart(conn, g, user.id, removed=False)


class Person(BaseModel):
    user_id: str = Field(max_length=64)


@router.post("/groups/{g}/remove", status_code=204)
def remove(g: str, body: Person, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        if group["creator_id"] != user.id:
            raise ApiError(403)
        if body.user_id == user.id:
            raise ApiError(400)  # that is leaving
        if body.user_id not in policy.active_members(conn, g):
            raise ApiError(404)
        erase.depart(conn, g, body.user_id, removed=True)


# --- blocking -------------------------------------------------------------------------


def _have_shared(conn: Conn, user_id: str, other: str) -> bool:
    """Whether the two were ever in a group together. Anyone else does not exist."""
    return (
        conn.execute(
            "SELECT 1 FROM member a JOIN member b ON b.group_id = a.group_id"
            " WHERE a.user_id = ? AND b.user_id = ?",
            (user_id, other),
        ).fetchone()
        is not None
    )


@router.get("/blocks")
def blocks(user: User = Depends(current_user)):
    """Only those you blocked yourself, so you can lift it."""
    with db.read() as conn:
        rows = conn.execute(
            "SELECT u.id, u.name, u.handle FROM block b JOIN app_user u ON u.id = b.blocked_id"
            " WHERE b.user_id = ? ORDER BY u.name, u.id",
            (user.id,),
        ).fetchall()
    return [{"id": r["id"], "name": r["name"] or r["handle"]} for r in rows]


@router.post("/blocks", status_code=204)
def block(body: Person, user: User = Depends(current_user)):
    other = body.user_id
    if other == user.id:
        raise ApiError(400)
    with db.write() as conn:
        if not _have_shared(conn, user.id, other):
            raise ApiError(404)
        conn.execute(
            "INSERT OR IGNORE INTO block(user_id, blocked_id) VALUES (?, ?)", (user.id, other)
        )
        erase.drop_snap_pushes(conn, user.id, other)
        erase.drop_snap_pushes(conn, other, user.id)
        pair.end_barred(conn, user.id)
        # The blocker's own screens only.
        for group_id in erase.groups_of(conn, user.id):
            stream.hint({user.id}, "plant", group_id)
        stream.hint({user.id}, "pile")


@router.delete("/blocks/{u}", status_code=204)
def unblock(u: str, user: User = Depends(current_user)):
    with db.write() as conn:
        conn.execute("DELETE FROM block WHERE user_id = ? AND blocked_id = ?", (user.id, u))
        for group_id in erase.groups_of(conn, user.id):
            stream.hint({user.id}, "plant", group_id)
        stream.hint({user.id}, "pile")


# --- reporting ------------------------------------------------------------------------


class Report(BaseModel):
    kind: Literal["photo", "reply", "story", "person"]
    id: str = Field(max_length=64)
    reason: str = Field(max_length=REASON_MAX)


@router.post("/reports", status_code=204)
def report(body: Report, user: User = Depends(current_user)):
    """Kept for the team. Reporting the same thing again replaces what was said."""
    with db.write() as conn:
        if body.kind == "person":
            seen = body.id != user.id and _have_shared(conn, user.id, body.id)
        else:
            seen = policy.can_see(conn, user.id, body.kind, body.id)
        if not seen:
            raise ApiError(404)
        conn.execute(
            "DELETE FROM report WHERE reporter_id = ? AND kind = ? AND ref_id = ?",
            (user.id, body.kind, body.id),
        )
        conn.execute(
            "INSERT INTO report(id, reporter_id, kind, ref_id, reason, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                new_id(),
                user.id,
                body.kind,
                body.id,
                body.reason.strip(),
                clock.iso(clock.now(user.world_id)),
            ),
        )


# --- the account ----------------------------------------------------------------------


class Pin(BaseModel):
    pin: str = Field(pattern=r"^[0-9]{6}$")


@router.delete("/me", status_code=204)
def delete_me(body: Pin, request: Request, user: User = Depends(current_user)):
    auth.verify(user.handle, body.pin)  # wrong PINs count towards the lock
    with db.write() as conn:
        erase.delete_account(conn, user.id)
    response = Response(status_code=204)
    auth.end_session(request, response)
    return response

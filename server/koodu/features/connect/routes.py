from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from koodu import clock, db, events, limits, policy, stream, words
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.connect import happenings, service

router = APIRouter()
json = service.json
OWN_MOST = 5


class Profile(BaseModel):
    interests: dict[str, int] = Field(default_factory=dict, max_length=len(service.CATEGORIES))
    own: list[str] = Field(default_factory=list, max_length=OWN_MOST)
    share: bool = False
    suggest: bool = True


@router.get("/connect/profile")
def get_profile(user: User = Depends(current_user)):
    """Only ever the caller's own. There is no way to ask for someone else's."""
    with db.read() as conn:
        return service.profile(conn, user.id) | {"choices": service.CATEGORIES}


@router.put("/connect/profile")
def put_profile(body: Profile, user: User = Depends(current_user)):
    if not set(body.interests) <= set(service.CATEGORIES):
        raise ApiError(400)
    own = [" ".join(o.split())[:30] for o in body.own]
    with db.write() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO interest_profile VALUES (?, ?, ?, ?, ?, ?)",
            (
                user.id,
                json.dumps({k: 2 if v > 1 else 1 for k, v in body.interests.items()}),
                json.dumps([o for o in dict.fromkeys(own) if o], ensure_ascii=False),
                int(body.share),
                int(body.suggest),
                clock.iso(clock.now(user.world_id)),
            ),
        )
        # What was suggested from the old interests, and not kept, is made again.
        conn.execute(
            "DELETE FROM topic WHERE user_id = ? AND state = 'open' AND shared_at IS NULL",
            (user.id,),
        )
        return service.profile(conn, user.id) | {"choices": service.CATEGORIES}


def _today(group) -> str:
    return clock.local_date(group["world_id"], group["tz"]).isoformat()


def _listed(conn: Conn, user: User, group) -> dict:
    mine = service.profile(conn, user.id)
    rows = conn.execute(
        "SELECT * FROM topic WHERE user_id = ? AND group_id = ? AND local_date = ?"
        " AND state != 'dismissed' ORDER BY created_at DESC, rowid DESC LIMIT ?",
        (user.id, group["id"], _today(group), 1 + service.ALTERNATIVES),
    ).fetchall()
    return {
        "on": mine["suggest"],
        "ready": bool(mine["interests"]),
        "live": happenings.connected,
        "topics": [service.shape(conn, row, user.id) for row in rows] if mine["suggest"] else [],
    }


@router.get("/groups/{g}/topics")
def topics(g: str, user: User = Depends(current_user)):
    """Today's topic for me here; the first look of the day makes one. It grows nothing."""
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        listed = _listed(conn, user, group)
        had = conn.execute(
            "SELECT 1 FROM topic WHERE user_id = ? AND group_id = ? AND local_date = ?",
            (user.id, g, _today(group)),
        ).fetchone()
        if listed["on"] and listed["ready"] and not had:
            service.suggest(conn, user, group, _today(group))
            listed = _listed(conn, user, group)
        return listed


@router.post("/groups/{g}/topics")
def another(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        if not service.profile(conn, user.id)["suggest"]:
            raise ApiError(404)
        limits.take(conn, "topic", user.id)
        service.suggest(conn, user, group, _today(group))
        return _listed(conn, user, group)


@router.get("/topics/saved")
def saved(user: User = Depends(current_user)):
    with db.read() as conn:
        rows = conn.execute(
            "SELECT * FROM topic WHERE user_id = ? AND state = 'saved' ORDER BY created_at DESC",
            (user.id,),
        ).fetchall()
        return [
            service.shape(conn, r, user.id)
            for r in rows
            if policy.is_member(conn, r["group_id"], user.id)
        ]


def _find(conn: Conn, user: User, id: str):
    row = conn.execute("SELECT * FROM topic WHERE id = ?", (id,)).fetchone()
    if row is None:
        raise ApiError(404)
    policy.require_group(conn, user.id, row["group_id"])
    if row["user_id"] != user.id and (
        row["shared_at"] is None or row["user_id"] in policy.hidden(conn, user.id)
    ):
        raise ApiError(404)
    return row


@router.get("/topics/{id}")
def one(id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        return service.shape(conn, _find(conn, user, id), user.id)


@router.post("/topics/{id}/{step}")
def move(
    id: str,
    step: Literal["save", "unsave", "dismiss", "share", "unshare"],
    user: User = Depends(current_user),
):
    """`share` puts the topic in the courtyard's timeline. Who else likes it stays out."""
    with db.write() as conn:
        row = _find(conn, user, id)
        if row["user_id"] != user.id:
            raise ApiError(404)
        g = row["group_id"]
        if step in ("share", "unshare"):
            if (step == "share") == (row["shared_at"] is not None):
                return service.shape(conn, row, user.id)
            now = clock.iso(clock.now(user.world_id))
            conn.execute(
                "UPDATE topic SET shared_at = ? WHERE id = ?",
                (now if step == "share" else None, id),
            )
            if step == "share":
                events.record(conn, g, "topic", user.id, id)
            else:
                conn.execute("DELETE FROM event WHERE kind = 'topic' AND ref_id = ?", (id,))
            stream.hint(policy.active_members(conn, g), "plant", g)
        else:
            state = {"save": "saved", "unsave": "open", "dismiss": "dismissed"}[step]
            conn.execute("UPDATE topic SET state = ? WHERE id = ?", (state, id))
        return service.shape(conn, _find(conn, user, id), user.id)


def _words(conn: Conn, user: User, id: str) -> tuple[str, str]:
    row = _find(conn, user, id)
    return "\n".join(x for x in (row["body"], row["starter"]) if x), row["lang"]


words.register("topic", _words)

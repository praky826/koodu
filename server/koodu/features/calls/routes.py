"""HTTP routes (CONTRACTS 2, T8 rows), for a group and for one person.

Answers hold the display names of those in the call now, and nothing about who rang,
who was asked or who has gone.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends
from livekit import api

from koodu import clock, config, db, limits, notify_queue, policy, scheduler, stream
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.features.calls import pair, presence
from koodu.ids import new_id

router = APIRouter()

ON_VIDEO = 8  # later joiners may only use the microphone
TOKEN_LIFE = timedelta(minutes=10)  # to get into the room; LiveKit renews it from there


def _wake() -> None:
    """A tick just after the beat that was just saved would run out."""
    # Whole seconds, so many beats share one tick. Real time, not a sandbox's.
    at = (clock.now() + presence.GONE_AFTER).replace(microsecond=0)
    scheduler.wake(at + timedelta(seconds=1))


def _token(room: str, name: str, video: bool) -> str:
    """A new random identity every time: the service learns nothing that lasts."""
    env = config.read_env()
    sources = ["camera", "microphone"] if video else ["microphone"]
    return (
        api.AccessToken(env.get("LIVEKIT_API_KEY"), env.get("LIVEKIT_API_SECRET"))
        .with_identity(new_id())
        .with_name(name)
        .with_ttl(TOKEN_LIFE)
        .with_grants(api.VideoGrants(room_join=True, room=room, can_publish_sources=sources))
        .to_jwt()
    )


def _answer(present: list[str], room: str, name: str, video: bool) -> dict:
    mode = config.settings().call_mode
    answer = {"mode": mode, "present": present}
    if mode == "livekit":
        answer["url"] = config.read_env()["LIVEKIT_URL"]
        answer["token"] = _token(room, name, video)
    return answer


@router.post("/groups/{g}/call")
def join(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        presence.settle(conn, group)
        if not presence.is_open(conn, g):
            limits.take(conn, "call_start", g)
            room = presence.start(conn, presence.of_group(g), group["world_id"])
            others = policy.active_members(conn, g) - {user.id}
            stream.hint(others, "call", g)
            notify_queue.push(
                conn, "call", others, g, vars={"group": group["name"]}, dedupe=f"call:{room}"
            )
        room = presence.room(conn, presence.of_group(g))
        others_in = sum(1 for r in presence.there(conn, g) if r["user_id"] != user.id)
        presence.arrive(conn, group, user.id)
        presence.count(conn, group)
        present = presence.names(conn, g, user.id)
        # The room shows a name to everyone in it, so leave it out if a block is involved.
        blocks = policy.hidden(conn, user.id) & policy.active_members(conn, g)
    _wake()
    name = "" if blocks else user.person()["name"]
    return _answer(present, room, name, others_in < ON_VIDEO)


@router.post("/groups/{g}/call/beat")
def beat(g: str, user: User = Depends(current_user)):
    """An empty list means the call is over."""
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        presence.settle(conn, group)
        if not presence.is_open(conn, g):
            return {"present": []}
        presence.arrive(conn, group, user.id)
        presence.count(conn, group)
        present = presence.names(conn, g, user.id)
    _wake()
    return {"present": present}


@router.post("/groups/{g}/call/leave")
def leave(g: str, user: User = Depends(current_user)):
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        presence.settle(conn, group)
        if conn.execute(
            "SELECT 1 FROM live_presence WHERE group_id = ? AND user_id = ?", (g, user.id)
        ).fetchone():
            presence.arrive(conn, group, user.id)  # they were still there until now
            presence.count(conn, group)
            conn.execute(
                "DELETE FROM live_presence WHERE group_id = ? AND user_id = ?", (g, user.id)
            )
            presence.settle(conn, group)
        return {"present": presence.names(conn, g, user.id)}


# --- one to one -----------------------------------------------------------------------


def _callee(conn, user: User, other: str) -> None:
    """Someone who shares no group with you, or a block either way, does not exist."""
    if not pair.may_call(conn, user.id, other):
        raise ApiError(404)


@router.get("/people/calls")
def ringing(user: User = Depends(current_user)):
    with db.read() as conn:
        return pair.ringing(conn, user.id, user.world_id)


@router.post("/people/{u}/call")
def join_one(u: str, user: User = Depends(current_user)):
    """Open or answer. Only the other person is rung, with no push."""
    with db.write() as conn:
        _callee(conn, user, u)
        line = pair.line(user.id, u)
        pair.settle(conn, user.id, u, user.world_id)
        room = presence.room(conn, line)
        if room is None:
            limits.take(conn, "call_start", ":".join(line.key))
            room = presence.start(conn, line, user.world_id)
            stream.hint({u}, "call")
        presence.stamp(conn, line, user.world_id, user.id)
        present = pair.names(conn, user.id, u)
    _wake()
    return _answer(present, room, user.person()["name"], True)


@router.post("/people/{u}/beat")
def beat_one(u: str, user: User = Depends(current_user)):
    """An empty list means the call is over."""
    with db.write() as conn:
        _callee(conn, user, u)
        line = pair.line(user.id, u)
        pair.settle(conn, user.id, u, user.world_id)
        if presence.room(conn, line) is None:
            return {"present": []}
        presence.stamp(conn, line, user.world_id, user.id)
        pair.count(conn, user.id, u)
        present = pair.names(conn, user.id, u)
    _wake()
    return {"present": present}


@router.post("/people/{u}/called", status_code=204)
def called(u: str, user: User = Depends(current_user)):
    """They talked on an ordinary phone. The plants have heard it; who it was is not kept."""
    with db.write() as conn:
        _callee(conn, user, u)
        pair.talked(conn, user.id, u)


@router.post("/people/{u}/leave")
def leave_one(u: str, user: User = Depends(current_user)):
    """Hanging up ends it for both. From someone who is not in it, nothing happens, so the
    caller cannot tell that a ring was turned down."""
    with db.write() as conn:
        _callee(conn, user, u)
        pair.settle(conn, user.id, u, user.world_id)
        if any(r["user_id"] == user.id for r in pair.there(conn, user.id, u)):
            presence.stamp(conn, pair.line(user.id, u), user.world_id, user.id)
            pair.count(conn, user.id, u)  # they were still there until now
            pair.end(conn, user.id, u)
    return {"present": []}

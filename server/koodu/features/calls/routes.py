"""HTTP routes (CONTRACTS 2, T8 rows).

Answers hold the display names of those in the call now, and nothing about who rang,
who was asked or who has gone.
"""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends
from livekit import api

from koodu import clock, config, db, limits, notify_queue, policy, scheduler, stream
from koodu.auth import User, current_user
from koodu.features.calls import presence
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


@router.post("/groups/{g}/call")
def join(g: str, user: User = Depends(current_user)):
    mode = config.settings().call_mode
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        presence.settle(conn, group)
        if not presence.is_open(conn, g):
            limits.take(conn, "call_start", g)
            room = new_id()
            conn.execute(
                "INSERT INTO live_call(group_id, room, opened_at) VALUES (?, ?, ?)",
                (g, room, clock.iso(clock.now(group["world_id"]))),
            )
            others = policy.active_members(conn, g) - {user.id}
            stream.hint(others, "call", g)
            notify_queue.push(
                conn, "call", others, g, vars={"group": group["name"]}, dedupe=f"call:{room}"
            )
        room = conn.execute("SELECT room FROM live_call WHERE group_id = ?", (g,)).fetchone()[
            "room"
        ]
        others_in = sum(1 for r in presence.there(conn, g) if r["user_id"] != user.id)
        presence.arrive(conn, group, user.id)
        presence.count(conn, group)
        answer = {"mode": mode, "present": presence.names(conn, g, user.id)}
        # The room shows a name to everyone in it, so leave it out if a block is involved.
        blocks = policy.hidden(conn, user.id) & policy.active_members(conn, g)
    _wake()
    if mode == "livekit":
        name = "" if blocks else user.person()["name"]
        answer["url"] = config.read_env()["LIVEKIT_URL"]
        answer["token"] = _token(room, name, others_in < ON_VIDEO)
    return answer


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

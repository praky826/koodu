"""/sync, /stream and /health."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse

from koodu import clock, config, db, policy, stream
from koodu.auth import User, current_user

router = APIRouter()


def sync_result(user: User) -> dict:
    """Counts only. Also what /demo/advance returns."""
    now = clock.now(user.world_id)
    with db.read() as conn:
        hidden = policy.hidden(conn, user.id)
        owners = conn.execute(
            "SELECT p.owner_id AS who FROM photo_view v JOIN photo p ON p.id = v.photo_id"
            " WHERE v.viewer_id = ? AND v.opened_at IS NULL AND v.gone_at IS NULL"
            " AND p.kind = 'instant' AND p.release_at <= ? AND p.expires_at > ?",
            (user.id, clock.iso(now), clock.iso(now)),
        ).fetchall()
        replies = conn.execute(
            "SELECT sender_id AS who FROM reply WHERE recipient_id = ? AND read_at IS NULL",
            (user.id,),
        ).fetchall()
        calls = conn.execute(
            "SELECT c.group_id FROM live_call c JOIN member m ON m.group_id = c.group_id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0 ORDER BY c.group_id",
            (user.id,),
        ).fetchall()
    return {
        "pile": sum(1 for row in owners if row["who"] not in hidden),
        "inbox": sum(1 for row in replies if row["who"] not in hidden),
        "calls": [row["group_id"] for row in calls],
        "world": {"is_demo": user.world_id is not None, "now": clock.iso(now)},
    }


@router.get("/sync")
def sync(user: User = Depends(current_user)):
    return sync_result(user)


@router.get("/stream")
async def open_stream(user: User = Depends(current_user)):
    return StreamingResponse(
        stream.events(user.id),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"},
    )


@router.get("/health")
def health():
    s = config.settings()
    return {
        "ok": True,
        "ai": s.sarvam_mode,
        "voice": s.voice_mode,
        "calls": s.call_mode,
    }

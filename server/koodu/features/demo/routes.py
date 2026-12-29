"""HTTP routes (CONTRACTS 2, T12 rows)."""

from __future__ import annotations

import asyncio
import logging
import math
from contextlib import asynccontextmanager
from datetime import datetime, time, timedelta
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel
from starlette.concurrency import run_in_threadpool

from koodu import auth, clock, config, db, limits, scheduler, stream
from koodu.auth import User, current_user
from koodu.core.live import sync_result
from koodu.errors import ApiError
from koodu.features.demo import people, sample, seed

log = logging.getLogger("koodu.demo")

LOOK_EVERY_S = 2
WEEK = timedelta(days=7)
MORNING = time(9)
AGAIN = 3  # how many of the last photos a repeated call tells of


def _anything_due() -> bool:
    with db.read() as conn:
        worlds = [row["id"] for row in conn.execute("SELECT id FROM world")]
    return any(people.due(world_id) for world_id in worlds)


async def _nudge() -> None:
    """The scheduler ticks once a minute, too slow for someone watching. When a sample
    person has something to do, ask it for a tick now."""
    while True:
        await asyncio.sleep(LOOK_EVERY_S)
        try:
            if await asyncio.to_thread(_anything_due):
                scheduler.wake(clock.now())
        except Exception:
            log.exception("demo look failed")


@asynccontextmanager
async def lifespan(app):
    people.use(app)
    task = asyncio.create_task(_nudge())
    try:
        yield
    finally:
        task.cancel()


router = APIRouter(lifespan=lifespan)


@router.post("/demo/start")
async def start(request: Request, response: Response):
    with db.write() as conn:
        limits.take(conn, "sandbox", request.client.host if request.client else "")
    world_id, guest = await run_in_threadpool(seed.create)
    auth.start_session(response, guest)
    with db.write() as conn:  # the account ends with its sandbox
        conn.execute(
            "UPDATE session SET expires_at = ? WHERE user_id = ?",
            (clock.iso(clock.now() + seed.LASTS), guest),
        )
        row = conn.execute("SELECT * FROM app_user WHERE id = ?", (guest,)).fetchone()
    await people.act(world_id)  # their stories are there from the start
    await scheduler.tick(world_id)  # and so are last week's wraps
    return User.from_row(row).me()


def _move(world_id: str, target: datetime) -> None:
    seconds = math.ceil((target - clock.now(world_id)).total_seconds())
    with db.write() as conn:
        conn.execute(
            "UPDATE world SET offset_s = offset_s + ? WHERE id = ?", (max(seconds, 0), world_id)
        )


def _short_of_news(world_id: str, target: datetime) -> list[dict]:
    """What the sample people still have to send for that Saturday's wrapped to be full:
    nothing, unless the visit began too late in the week for the history to fall in it."""
    since = clock.iso(target - WEEK)
    with db.read() as conn:
        rows = conn.execute(
            "SELECT u.handle, r.laugh, r.heart FROM photo p JOIN app_user u ON u.id = p.owner_id"
            " JOIN reaction r ON r.photo_id = p.id"
            " WHERE u.world_id = ? AND p.release_at > ?",
            (world_id, since),
        ).fetchall()
    have = {sample.key_of(row["handle"]) for row in rows}
    return [spec for spec in sample.data()["saturday"] if spec["by"] not in have]


async def _fill_week(world_id: str, target: datetime) -> None:
    missing = _short_of_news(world_id, target)
    if not missing:
        return
    with db.read() as conn:
        ids = {
            sample.key_of(row["handle"]): row["id"]
            for row in conn.execute(
                "SELECT id, handle FROM app_user WHERE world_id = ?", (world_id,)
            )
        }
        groups = {
            row["user_id"]: row["group_id"]
            for row in conn.execute(
                "SELECT m.user_id, m.group_id FROM member m JOIN grp g ON g.id = m.group_id"
                " WHERE g.world_id = ?",
                (world_id,),
            )
        }
    sent = []
    for spec in missing:
        owner = ids.get(spec["by"])
        if owner not in groups:
            continue
        step = people.photo_step(
            owner,
            f"saturday-{target.date()}",
            spec,
            kind="snap",
            group_id=groups[owner],
        )
        response = await people.do(step)
        if response.status_code == 200:
            sent.append((response.json()["id"], spec))
    # Past the Undo time, so the others can open them.
    _move(world_id, clock.now(world_id) + seed.UNDO + timedelta(seconds=1))
    await scheduler.tick(world_id)
    for photo_id, spec in sent:
        path = f"/photos/{photo_id}"
        for key in {*spec.get("laughs", []), *spec.get("hearts", [])}:
            viewer = ids.get(key)
            if viewer is None:
                continue
            reactions = {
                "laugh": key in spec.get("laughs", []),
                "heart": key in spec.get("hearts", []),
            }
            await people.do((viewer, "POST", f"{path}/open", {}))
            await people.do((viewer, "PUT", f"{path}/reactions", {"json": reactions}))
            await people.do((viewer, "POST", f"{path}/close", {}))


class Advance(BaseModel):
    to: Literal["four_pm", "next_day", "saturday"]


@router.post("/demo/advance")
async def advance(body: Advance, user: User = Depends(current_user)):
    """Move this sandbox's clock forward, and nothing else's."""
    world_id = user.world_id
    if world_id is None:
        raise ApiError(404)
    now = clock.now(world_id)
    local = now.astimezone(ZoneInfo(user.tz))
    if body.to == "next_day":
        # The morning: at 4 pm the app would open the camera by itself.
        target = datetime.combine(local.date() + timedelta(days=1), MORNING, local.tzinfo)
    elif body.to == "four_pm":
        target = datetime.combine(local.date(), time(16), local.tzinfo)
        if target <= local:
            target += timedelta(days=1)
    else:
        target = sample.next_saturday(now)
        await _fill_week(world_id, target)
    _move(world_id, target)
    await scheduler.tick(world_id)
    for kind in ("pile", "inbox", "snaps", "plant", "elder", "wrapped"):
        stream.hint({user.id}, kind)
    return sync_result(user)


@router.get("/demo/ai")
def ai_here(user: User = Depends(current_user)):
    """Whether Sarvam is really at work, for the list of what it does in each feature."""
    if user.world_id is None:
        raise ApiError(404)
    return {"live": config.settings().sarvam_mode == "live"}


@router.post("/demo/call-again", status_code=204)
async def call_again(user: User = Depends(current_user)):
    """The grandparent's call can be played once more: the last few things shared are news
    again, and a "stop calling" said in play is undone. Does nothing while there is news."""
    if user.world_id is None:
        raise ApiError(404)
    with db.write() as conn:
        for elder in conn.execute(
            "SELECT e.id, e.group_id, e.news_cursor, e.consent FROM elder e"
            " JOIN grp g ON g.id = e.group_id WHERE g.world_id = ?",
            (user.world_id,),
        ).fetchall():
            shared = [
                row["id"]
                for row in conn.execute(
                    "SELECT id FROM event WHERE group_id = ? AND kind IN ('photo', 'moment')"
                    " ORDER BY id DESC LIMIT ?",
                    (elder["group_id"], AGAIN),
                )
            ]
            fresh = bool(shared) and shared[0] > elder["news_cursor"]
            cursor = elder["news_cursor"] if fresh or not shared else shared[-1] - 1
            conn.execute(
                "UPDATE elder SET news_cursor = ?, consent = 'yes' WHERE id = ?",
                (cursor, elder["id"]),
            )
    stream.hint({user.id}, "elder")

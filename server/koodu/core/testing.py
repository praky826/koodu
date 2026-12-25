"""Routes that exist only with KOODU_TEST=1 (refused unless the origin is localhost).

/test/capture is the foundation's proof that a camera picture survives the round trip
through the server, disk and SQLite. The real photo routes belong to T3.
"""

from __future__ import annotations

import io

from fastapi import APIRouter, Depends, File, UploadFile
from fastapi.responses import Response
from PIL import Image
from pydantic import BaseModel

from koodu import clock, config, db, scheduler
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.ids import new_id

router = APIRouter()


class Clock(BaseModel):
    now: str


@router.post("/test/clock", status_code=204)
async def set_clock(body: Clock):
    try:
        moment = clock.parse(body.now)
    except ValueError:
        raise ApiError(400) from None
    clock.set_test_time(moment)
    await scheduler.tick_all()


@router.post("/test/capture")
def capture(file: UploadFile = File(...), user: User = Depends(current_user)):
    try:
        image = Image.open(file.file)
        image.load()
    except (OSError, ValueError, Image.DecompressionBombError):
        raise ApiError(400) from None
    out = io.BytesIO()
    image.convert("RGB").save(out, "WEBP", quality=80)
    photo_id = new_id()
    relative = f"test/{photo_id}.webp"
    target = config.settings().data / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(out.getvalue())
    with db.write() as conn:
        conn.execute(
            "INSERT INTO photo(id, client_id, owner_id, kind, file, created_at)"
            " VALUES (?, ?, ?, 'test', ?, ?)",
            (photo_id, photo_id, user.id, relative, clock.iso(clock.now())),
        )
    return {"id": photo_id, "width": image.width, "height": image.height}


@router.get("/test/capture/{photo_id}")
def captured(photo_id: str, user: User = Depends(current_user)):
    with db.read() as conn:
        row = conn.execute(
            "SELECT file FROM photo WHERE id = ? AND owner_id = ? AND kind = 'test'",
            (photo_id, user.id),
        ).fetchone()
    if row is None:
        raise ApiError(404)
    return Response((config.settings().data / row["file"]).read_bytes(), media_type="image/webp")

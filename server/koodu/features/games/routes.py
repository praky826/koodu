"""Games people play side by side or on a call. Koodu only hears that one was played."""

from __future__ import annotations

import json
import random
from functools import cache

from fastapi import APIRouter, Depends

from koodu import clock, config, db, events, policy, quests, stream, tulsi
from koodu.auth import User, current_user
from koodu.errors import ApiError

router = APIRouter()
ROUND = 5


@cache
def bank() -> dict:
    return json.loads((config.ROOT / "content" / "games.en.json").read_text(encoding="utf-8"))


@router.get("/groups/{g}/play/{game}")
def cards(g: str, game: str, user: User = Depends(current_user)):
    """A round, the same all day for everyone in the group, so they can play it together."""
    found = bank().get(game)
    if not isinstance(found, dict):
        raise ApiError(404)
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        today = clock.local_date(group["world_id"], group["tz"])
    pick = random.Random(f"{g}{game}{today}")
    listed = list(found["cards"])
    pick.shuffle(listed)
    return {"game": game, "source": "people", "cards": listed[:ROUND]}


@router.post("/groups/{g}/play/{game}/done", status_code=204)
def done(g: str, game: str, user: User = Depends(current_user)):
    """The end of a round. It counts for the plant and the day's quest like any game."""
    if game not in ("riddles", "zombie", "words", "scribble"):
        raise ApiError(404)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        events.record(conn, g, "played")
        tulsi.add(conn, g, user.id, "game")
        quests.did(conn, g, user.id, "game")
        stream.hint(policy.active_members(conn, g), "plant", g)

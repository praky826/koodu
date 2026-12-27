"""Things that happened in a group, for the news call and wrapped (CONTRACTS 4).

Private replies, reactions, stories, opens and undone photos create no event.
"""

from __future__ import annotations

from zoneinfo import ZoneInfo

from koodu import clock
from koodu.db import Conn

KINDS = (
    "photo",
    "task",
    "call",
    "stage",
    "elder_note",
    "moment",
    "memory",
    "quest",
    "game",
    "game_done",
    "bloom",
    "plant",
    "played",
    "topic",
    "quest_told",
)


def record(
    db: Conn,
    group_id: str,
    kind: str,
    actor_id: str | None = None,
    ref_id: str | None = None,
    n: int = 1,
) -> None:
    if kind not in KINDS:
        raise ValueError(f"unknown event kind {kind!r}")
    if kind in ("task", "call", "quest", "plant", "played"):  # who did it is never kept
        actor_id = None
    if kind == "call":
        ref_id = None
    with db.tx():
        group = db.execute("SELECT world_id, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
        moment = clock.now(group["world_id"])
        db.execute(
            "INSERT INTO event(group_id, kind, actor_id, ref_id, n, local_date, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                group_id,
                kind,
                actor_id,
                ref_id,
                n,
                moment.astimezone(ZoneInfo(group["tz"])).date().isoformat(),
                clock.iso(moment),
            ),
        )

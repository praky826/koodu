"""The plant, as the rest of the server sees it (CONTRACTS 4).

Friends' apple tree only ever gains points (`rule`). A family's tulsi takes 30 good days and
slips back after a day when someone was quiet (`month`). A photo undone or an account
deleted takes nothing back.

`plant_share` holds, until the day is over and judged, the first photo sender of a friends
group and everyone who shared or did a task in a family. It never says what they did, and nothing
sent to a client says who they are.
"""

from __future__ import annotations

import json
import zlib
from datetime import date
from zoneinfo import ZoneInfo

from koodu import clock, events, notify_queue, policy, stream
from koodu.features.plant import month, rule


def _seed(group_id: str) -> int:
    """The same plant for everyone, for ever."""
    return zlib.crc32(group_id.encode())


def _saved(db, group_id: str) -> dict:
    row = db.execute("SELECT state_json FROM plant WHERE group_id = ?", (group_id,)).fetchone()
    if row is None:
        return rule.new_state()
    state = json.loads(row["state_json"])
    if state["today"]:
        first = db.execute(
            "SELECT user_id FROM plant_share WHERE group_id = ? AND local_date = ?",
            (group_id, state["today"]["day"]),
        ).fetchone()
        state["today"]["by"] = first and first["user_id"]
    return state


def _everyone(db, group, day: date) -> bool:
    """Whether each of today's members who was already in the group on that day did
    something then. Someone who joined during it is not waited for."""
    zone = ZoneInfo(group["tz"])
    waited_for = {
        row["user_id"]
        for row in db.execute(
            "SELECT user_id, joined_at FROM member"
            " WHERE group_id = ? AND left_at IS NULL AND removed = 0",
            (group["id"],),
        )
        if clock.parse(row["joined_at"]).astimezone(zone).date() < day
    }
    took_part = {
        row["user_id"]
        for row in db.execute(
            "SELECT user_id FROM plant_share WHERE group_id = ? AND local_date = ?",
            (group["id"], day.isoformat()),
        )
    }
    return waited_for <= took_part


def _load(db, group_id: str) -> dict:
    """As it is today: a tulsi's past days are judged, which only `settle` writes down."""
    state = _saved(db, group_id)
    group = _group(db, group_id)
    if group["type"] == "friends":
        return state
    today = clock.local_date(group["world_id"], group["tz"])
    return month.judge(state, today, lambda day: _everyone(db, group, day), _seed(group_id))


def _group(db, group_id: str):
    return db.execute("SELECT * FROM grp WHERE id = ?", (group_id,)).fetchone()


def settle(db, group_id: str) -> dict:
    """Judge the days that are over and keep the result. Call it before a day's shares go."""
    with db.tx():
        old, new = _saved(db, group_id), _load(db, group_id)
        if new != old:
            save(db, group_id, new)
        for _ in range(rule.stage(old) - rule.stage(new)):
            events.record(db, group_id, "stage_down")  # so that wrapped can count back
    return new


def save(db, group_id: str, state: dict) -> None:
    today = state["today"]
    if today and today["by"]:
        db.execute(
            "INSERT OR IGNORE INTO plant_share(group_id, local_date, user_id) VALUES (?, ?, ?)",
            (group_id, today["day"], today["by"]),
        )
        state = state | {"today": today | {"by": None}}
    db.execute(
        "INSERT INTO plant(group_id, state_json) VALUES (?, ?)"
        " ON CONFLICT(group_id) DO UPDATE SET state_json = excluded.state_json",
        (group_id, json.dumps(state)),
    )


def stage(db, group_id: str) -> int:
    return rule.stage(_load(db, group_id))


def is_tree(db, group_id: str) -> bool:
    """Friends grow an apple tree, a family a tulsi."""
    return _group(db, group_id)["type"] == "friends"


def stage_key(stage: int, tree: bool) -> str:
    """The words for a stage, as in web/src/ui/plant/kind.ts."""
    return f"core.tree.{stage}" if tree and stage > 1 else f"core.stage.{stage}"


def view(db, group_id: str, user_id: str) -> dict:
    """The `PlantState` shape. `seen` is the pots when this viewer last looked."""
    state = _load(db, group_id)
    group = _group(db, group_id)
    trouble = state.get("trouble")
    seen = db.execute(
        "SELECT pots_json FROM plant_seen WHERE group_id = ? AND user_id = ?", (group_id, user_id)
    ).fetchone()
    return {
        "seed": _seed(group_id),
        "stage": rule.stage(state),
        "pots": state["pots"],
        "today": rule.showing(state, clock.local_date(group["world_id"], group["tz"])),
        "seen": json.loads(seen["pots_json"]) if seen else None,
        "trouble": trouble and trouble["cause"],  # never who was quiet, or how many
    }


def look(db, group_id: str, user_id: str) -> dict:
    """`view`, and remember that this viewer has now seen it."""
    with db.tx():
        settle(db, group_id)
        result = view(db, group_id, user_id)
        db.execute(
            "INSERT INTO plant_seen(group_id, user_id, pots_json) VALUES (?, ?, ?)"
            " ON CONFLICT(group_id, user_id) DO UPDATE SET pots_json = excluded.pots_json",
            (group_id, user_id, json.dumps(result["pots"])),
        )
    return result


def add(db, group_id: str, user_id: str | None, source: str) -> None:
    """source: snap | instant | task | call | elder. user_id is whoever did it, or None
    when nobody in the group did: it is only ever used to judge a family's day and for the
    bonus friends get for photos from two people."""
    with db.tx():
        group = _group(db, group_id)
        today = clock.local_date(group["world_id"], group["tz"])
        if group["type"] == "friends":
            old = _load(db, group_id)
            new = rule.apply(old, today, source, user_id)
        else:
            old = settle(db, group_id)
            new = month.apply(old, today, source)
            if user_id:
                db.execute(
                    "INSERT OR IGNORE INTO plant_share(group_id, local_date, user_id)"
                    " VALUES (?, ?, ?)",
                    (group_id, today.isoformat(), user_id),
                )
        if new == old:
            return
        save(db, group_id, new)
        if new["pots"] == old["pots"]:
            return
        members = policy.active_members(db, group_id)
        # For an instant the only hint allowed is `pile`.
        if source != "instant":
            stream.hint(members, "plant", group_id)
        reached = rule.stage(new)
        if reached > rule.stage(old):
            events.record(db, group_id, "stage")
            notify_queue.push(
                db,
                "stage",
                members,
                group_id,
                vars={"group": group["name"]},
                dedupe=f"stage:{group_id}:{reached}",
            )

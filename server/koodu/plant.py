"""The plant, as the rest of the server sees it (CONTRACTS 4).

Points only ever go up, so a photo undone or an account deleted takes nothing back. The
first photo sender of a day is kept for that day alone, in `plant_share`, so that the row
goes when the account does.
"""

from __future__ import annotations

import json
import zlib

from koodu import clock, events, notify_queue, policy, stream
from koodu.features.plant import rule


def _load(db, group_id: str) -> dict:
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
    """Friends grow an apple tree, a family a tulsi. The rule is the same for both."""
    row = db.execute("SELECT type FROM grp WHERE id = ?", (group_id,)).fetchone()
    return row["type"] == "friends"


def stage_key(stage: int, tree: bool) -> str:
    """The words for a stage, as in web/src/ui/plant/kind.ts."""
    return f"core.tree.{stage}" if tree and stage > 1 else f"core.stage.{stage}"


def view(db, group_id: str, user_id: str) -> dict:
    """The `PlantState` shape. `seen` is the pots when this viewer last looked."""
    state = _load(db, group_id)
    group = db.execute("SELECT world_id, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
    seen = db.execute(
        "SELECT pots_json FROM plant_seen WHERE group_id = ? AND user_id = ?", (group_id, user_id)
    ).fetchone()
    return {
        "seed": zlib.crc32(group_id.encode()),  # the same plant for everyone, for ever
        "stage": rule.stage(state),
        "pots": state["pots"],
        "today": rule.showing(state, clock.local_date(group["world_id"], group["tz"])),
        "seen": json.loads(seen["pots_json"]) if seen else None,
    }


def look(db, group_id: str, user_id: str) -> dict:
    """`view`, and remember that this viewer has now seen it."""
    with db.tx():
        result = view(db, group_id, user_id)
        db.execute(
            "INSERT INTO plant_seen(group_id, user_id, pots_json) VALUES (?, ?, ?)"
            " ON CONFLICT(group_id, user_id) DO UPDATE SET pots_json = excluded.pots_json",
            (group_id, user_id, json.dumps(result["pots"])),
        )
    return result


def add(db, group_id: str, user_id: str | None, source: str) -> None:
    """source: snap | instant | task | call | elder. user_id is given for photos only."""
    with db.tx():
        group = db.execute(
            "SELECT name, world_id, tz FROM grp WHERE id = ?", (group_id,)
        ).fetchone()
        old = _load(db, group_id)
        new = rule.apply(old, clock.local_date(group["world_id"], group["tz"]), source, user_id)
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

"""The plant, as the rest of the server sees it (CONTRACTS 4).

A day's drops only ever go up, so a photo undone or an account deleted takes nothing
back. Who shared is kept for that day alone.
"""

from __future__ import annotations

from datetime import date, timedelta

from koodu import clock, events, notify_queue, policy, stream
from koodu.features.plant.rule import day_drops, plant_state


def state(db, group_id: str) -> tuple[int, int, int | None]:
    """(stage, drops, next_at)."""
    rows = db.execute("SELECT local_date, drops FROM plant_day WHERE group_id = ?", (group_id,))
    return plant_state({date.fromisoformat(r["local_date"]): r["drops"] for r in rows})


def week(db, group_id: str, world_id: str | None, tz: str) -> list[dict]:
    """The group's last 7 days, today last: whether each got a drop, and nothing more."""
    today = clock.local_date(world_id, tz)
    days = [(today - timedelta(days=n)).isoformat() for n in range(6, -1, -1)]
    rows = db.execute(
        "SELECT local_date FROM plant_day"
        " WHERE group_id = ? AND drops > 0 AND local_date BETWEEN ? AND ?",
        (group_id, days[0], days[-1]),
    )
    wet = {row["local_date"] for row in rows}
    return [{"date": day, "drop": day in wet} for day in days]


def view(db, group_id: str, user_id: str) -> dict:
    """The `PlantState` shape. `grew` compares with what this viewer last looked at."""
    stage, drops, next_at = state(db, group_id)
    seen = db.execute(
        "SELECT drops FROM plant_seen WHERE group_id = ? AND user_id = ?", (group_id, user_id)
    ).fetchone()
    grew = seen is not None and drops > seen["drops"]
    return {"stage": stage, "drops": drops, "next_at": next_at, "grew": grew}


def look(db, group_id: str, user_id: str) -> dict:
    """`view`, and remember that this viewer has now seen it."""
    with db.tx():
        result = view(db, group_id, user_id)
        db.execute(
            "INSERT INTO plant_seen(group_id, user_id, drops) VALUES (?, ?, ?)"
            " ON CONFLICT(group_id, user_id) DO UPDATE SET drops = excluded.drops",
            (group_id, user_id, result["drops"]),
        )
    return result


def add(db, group_id: str, user_id: str | None, source: str) -> None:
    """source: photo | task | call. user_id is None only for a call."""
    with db.tx():
        group = db.execute(
            "SELECT name, world_id, tz FROM grp WHERE id = ?", (group_id,)
        ).fetchone()
        today = clock.local_date(group["world_id"], group["tz"]).isoformat()
        if user_id is not None:
            db.execute(
                "INSERT OR IGNORE INTO plant_share(group_id, local_date, user_id) VALUES (?, ?, ?)",
                (group_id, today, user_id),
            )
        sharers = db.execute(
            "SELECT COUNT(*) AS n FROM plant_share WHERE group_id = ? AND local_date = ?",
            (group_id, today),
        ).fetchone()["n"]
        drops = day_drops(sharers, source == "call")
        old_stage, old_drops, _ = state(db, group_id)
        db.execute(
            "INSERT INTO plant_day(group_id, local_date, drops) VALUES (?, ?, ?)"
            " ON CONFLICT(group_id, local_date) DO UPDATE SET drops = max(drops, excluded.drops)",
            (group_id, today, drops),
        )
        stage, total, _ = state(db, group_id)
        if total == old_drops:
            return
        members = policy.active_members(db, group_id)
        # A photo gets no hint: for an instant the only one allowed is `pile`.
        if source != "photo":
            stream.hint(members, "plant", group_id)
        if stage > old_stage:
            events.record(db, group_id, "stage")
            notify_queue.push(
                db,
                "stage",
                members,
                group_id,
                vars={"group": group["name"]},
                dedupe=f"stage:{group_id}:{stage}",
            )

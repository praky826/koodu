"""Which three tasks a group has today: the same for all members, none repeated
within 7 days, drawn from its type plus `any`."""

from __future__ import annotations

import json
import random
from datetime import date, timedelta
from functools import cache

from koodu import config

PER_DAY = 3
NO_REPEAT_DAYS = 7


@cache
def bank() -> dict[str, list[dict]]:
    path = config.ROOT / "content" / "tasks.en.json"
    return json.loads(path.read_text(encoding="utf-8"))


def _of(group_type: str) -> list[dict]:
    """A kind of group without tasks of its own gets those for friends."""
    return bank().get(group_type) or bank()["friends"]


def todays(db, group, today: date) -> list[dict]:
    """[{slot, task_id, icon}] for this day, chosen on first use. `db` is in a transaction."""
    pool = {task["id"]: task["icon"] for task in _of(group["type"]) + bank()["any"]}
    # A day already chosen may name a task from outside this pool (the demo's quests).
    icons = {
        task["id"]: task["icon"]
        for tasks in bank().values()
        if isinstance(tasks, list)
        for task in tasks
    }
    rows = db.execute(
        "SELECT slot, task_id FROM task_day WHERE group_id = ? AND local_date = ? ORDER BY slot",
        (group["id"], today.isoformat()),
    ).fetchall()
    if not rows:
        since = today - timedelta(days=NO_REPEAT_DAYS - 1)
        recent = {
            row["task_id"]
            for row in db.execute(
                "SELECT task_id FROM task_day"
                " WHERE group_id = ? AND local_date >= ? AND local_date < ?",
                (group["id"], since.isoformat(), today.isoformat()),
            )
        }
        chosen = random.sample([id for id in pool if id not in recent], PER_DAY)
        db.executemany(
            "INSERT INTO task_day(group_id, local_date, slot, task_id) VALUES (?, ?, ?, ?)",
            [(group["id"], today.isoformat(), slot, id) for slot, id in enumerate(chosen)],
        )
        rows = [{"slot": slot, "task_id": id} for slot, id in enumerate(chosen)]
    return [
        {"slot": row["slot"], "task_id": row["task_id"], "icon": icons.get(row["task_id"], "")}
        for row in rows
    ]

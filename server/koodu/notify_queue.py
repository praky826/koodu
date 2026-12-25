"""Store a push. The notify feature (T9) delivers it (CONTRACTS 4)."""

from __future__ import annotations

import importlib
import json

from koodu import clock
from koodu.db import Conn
from koodu.ids import new_id


def _on_push():
    try:
        module = importlib.import_module("koodu.features.notify")
    except ModuleNotFoundError as error:
        if error.name != "koodu.features.notify":
            raise
        return None
    return getattr(module, "on_push", None)


def push(
    db: Conn,
    kind: str,
    user_ids,
    group_id: str | None = None,
    vars: dict | None = None,
    dedupe: str | None = None,
) -> None:
    """One queued item per user. A repeat of (user, dedupe) is ignored.

    After the transaction commits, notify.on_push(item_ids) is called if it exists.
    """
    with db.tx():
        stored: list[str] = []
        for user_id in sorted(set(user_ids)):
            user = db.execute("SELECT world_id FROM app_user WHERE id = ?", (user_id,)).fetchone()
            if user is None:
                continue
            item_id = new_id()
            moment = clock.iso(clock.now(user["world_id"]))
            cursor = db.execute(
                "INSERT OR IGNORE INTO push_item"
                "(id, user_id, kind, group_id, vars_json, created_at, state, send_after, dedupe)"
                " VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?)",
                (
                    item_id,
                    user_id,
                    kind,
                    group_id,
                    json.dumps(vars or {}, ensure_ascii=False),
                    moment,
                    moment,
                    dedupe,
                ),
            )
            if cursor.rowcount:
                stored.append(item_id)
        hook = _on_push()
        if stored and hook:
            db.after_commit(lambda: hook(stored))

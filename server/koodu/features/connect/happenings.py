"""Things going on in the world, only from a source that can be named.

Nothing is connected yet, so the table is empty and Koodu Connect uses topics that are always
good to talk about. A source is added by writing rows with `keep`. No language model ever
writes one, and an event that is old, unnamed or of unknown state is never shown.
"""

from __future__ import annotations

import json
from datetime import datetime, timedelta

from koodu import clock
from koodu.db import Conn

FRESH = timedelta(hours=6)  # how long what a source said is trusted
STILL_TALKED_ABOUT = timedelta(hours=36)
STATES = ("scheduled", "live", "finished")
connected = False  # turned on together with the first real source


def keep(conn: Conn, id: str, title: str, source: str, url: str, status: str, **more) -> None:
    if status not in STATES or not url.startswith("https://") or not source.strip():
        raise ValueError("a happening needs a named source, its https link and a known state")
    conn.execute(
        "INSERT OR REPLACE INTO happening(id, title, description, starts_at, ends_at, source,"
        " url, retrieved_at, categories_json, region, status) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
        (
            id,
            title,
            more.get("description", ""),
            more.get("starts_at"),
            more.get("ends_at"),
            source,
            url,
            more["retrieved_at"],
            json.dumps(more.get("categories", [])),
            more.get("region", "IN"),
            status,
        ),
    )


def current(conn: Conn, categories: list[str], now: datetime) -> list[dict]:
    out = []
    for row in conn.execute("SELECT * FROM happening ORDER BY starts_at DESC"):
        if row["status"] not in STATES or not set(json.loads(row["categories_json"])) & set(
            categories
        ):
            continue
        if now - clock.parse(row["retrieved_at"]) > FRESH:
            continue
        ends = clock.parse(row["ends_at"]) if row["ends_at"] else None
        over = row["status"] == "finished" or bool(ends and ends < now)
        if over and (ends is None or now - ends > STILL_TALKED_ABOUT):
            continue
        said = row["description"]
        out.append(dict(row) | {"said": f"It is over now. {said}".strip() if over else said})
    return out

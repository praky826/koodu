"""The timeline: a courtyard's scenes and echoes together, month by month, as far back as they go.

Like the journal it keeps nothing of its own, and it follows the same rules: only what was shared
with the whole courtyard, by people this person sees. A private echo, or one for chosen people, is
in no month and in no count. Peeks are looked at once, so they are not here.

A month is a month where the reader lives. Its items are small (no hearts, no replies, the start of
the words), so that a year can be read through; each one opens the scene or the echo itself.
"""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from koodu import clock, policy
from koodu.auth import User
from koodu.db import Conn

WORDS = 200  # as many letters of an echo as its two lines can hold

SCENES = (
    " FROM moment m JOIN moment_group x ON x.moment_id = m.id JOIN app_user u ON u.id = m.owner_id"
    " WHERE x.group_id = ?"
)
ECHOES = (
    " FROM memory m JOIN app_user u ON u.id = m.author_id WHERE m.group_id = ?"
    " AND m.visibility = 'group' AND m.reply_to IS NULL AND m.state = 'ready'"
)


def _shown(conn: Conn, user: User, g: str) -> set[str]:
    return policy.active_members(conn, g) - policy.hidden(conn, user.id)


def months(conn: Conn, user: User, g: str) -> list[dict]:
    """Every month that holds something, newest first, and how much."""
    shown, zone = _shown(conn, user, g), ZoneInfo(user.tz)
    found: dict[str, dict] = {}
    for what, who, sql in (("scenes", "owner_id", SCENES), ("echoes", "author_id", ECHOES)):
        for row in conn.execute(f"SELECT m.{who} AS by_id, m.created_at AS at{sql}", (g,)):
            if row["by_id"] in shown:
                key = clock.parse(row["at"]).astimezone(zone).strftime("%Y-%m")
                month = found.setdefault(key, {"month": key, "scenes": 0, "echoes": 0})
                month[what] += 1
    return sorted(found.values(), key=lambda one: one["month"], reverse=True)


def month(conn: Conn, user: User, g: str, key: str) -> list[dict]:
    """What was shared in one month ("2026-03"), newest first."""
    shown, zone = _shown(conn, user, g), ZoneInfo(user.tz)
    year, number = map(int, key.split("-"))
    start = datetime(year, number, 1, tzinfo=zone)
    end = datetime(year + number // 12, number % 12 + 1, 1, tzinfo=zone)
    when = " AND m.created_at >= ? AND m.created_at < ?"
    span = (g, clock.iso(start), clock.iso(end))

    def item(what: str, row) -> dict:
        return {
            "id": f"{what}:{row['id']}",
            "kind": what,
            "at": row["created_at"],
            "by": {"id": row["by_id"], "name": row["name"] or row["handle"]},
            "mine": row["by_id"] == user.id,
        }

    items = []
    for row in conn.execute(
        f"SELECT m.*, m.owner_id AS by_id, u.name, u.handle{SCENES}{when}", span
    ):
        if row["by_id"] in shown:
            scene = {
                "id": row["id"],
                "caption": row["caption"],
                "lang": row["lang"],
                "image_url": f"/api/moments/{row['id']}/image",
                "voice": row["voice_file"] is not None,
            }
            items.append(item("moment", row) | {"moment": scene})
    for row in conn.execute(
        f"SELECT m.*, m.author_id AS by_id, u.name, u.handle{ECHOES}{when}", span
    ):
        if row["by_id"] in shown:
            echo = {
                "id": row["id"],
                "kind": row["kind"],
                "title": row["title"],
                "question": row["question"],
                "words": (row["transcript"] or row["text"])[:WORDS],
                "lang": row["lang"],
                "audio": row["file"] is not None,
                "len": round(row["len_s"]),
            }
            items.append(item("memory", row) | {"memory": echo})
    items.sort(key=lambda one: one["at"], reverse=True)
    return items

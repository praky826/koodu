"""Who may see a memory, and what of it.

A memory belongs to its author. "group" is for the courtyard's members now, "selected"
for the people named who are still members, "private" for its author alone. A reply is
seen by whoever may see the memory it answers. Everything else is 404. Only the author is
ever told who was chosen.
"""

from __future__ import annotations

from datetime import timedelta

from koodu import clock, policy, words
from koodu.db import Conn
from koodu.errors import ApiError

# A restart can cut the writing down short. After this long it counts as failed.
WRITING_FOR = timedelta(minutes=3)


def _open_to(conn: Conn, user_id: str, memory) -> bool:
    if memory["author_id"] == user_id:
        return True
    if memory["visibility"] not in ("group", "selected"):
        return False
    if not policy.is_member(conn, memory["group_id"], user_id):
        return False
    if memory["author_id"] in policy.hidden(conn, user_id):
        return False
    if memory["visibility"] == "group":
        return True
    return (
        conn.execute(
            "SELECT 1 FROM memory_to WHERE memory_id = ? AND user_id = ?", (memory["id"], user_id)
        ).fetchone()
        is not None
    )


def find(conn: Conn, user_id: str, id: str):
    """The row, or 404 for anyone it is not for."""
    memory = conn.execute("SELECT * FROM memory WHERE id = ?", (id,)).fetchone()
    if memory is None:
        raise ApiError(404)
    if memory["author_id"] == user_id:
        return memory
    if memory["reply_to"] is None:
        seen = _open_to(conn, user_id, memory)
    else:
        parent = conn.execute("SELECT * FROM memory WHERE id = ?", (memory["reply_to"],)).fetchone()
        seen = _open_to(conn, user_id, parent) and memory["author_id"] not in policy.hidden(
            conn, user_id
        )
    if not seen:
        raise ApiError(404)
    return memory


def audience(conn: Conn, memory) -> set[str]:
    """Everyone else who may see it now."""
    if memory["visibility"] == "private":
        return set()
    others = policy.recipients(conn, memory["author_id"], [memory["group_id"]])
    if memory["visibility"] == "group":
        return others
    rows = conn.execute("SELECT user_id FROM memory_to WHERE memory_id = ?", (memory["id"],))
    return others & {row["user_id"] for row in rows}


def shape(conn: Conn, user_id: str, memory) -> dict:
    author = conn.execute(
        "SELECT name, handle FROM app_user WHERE id = ?", (memory["author_id"],)
    ).fetchone()
    mine = memory["author_id"] == user_id
    late = clock.now(_world(conn, memory)) - clock.parse(memory["created_at"]) > WRITING_FOR
    working = memory["state"] == "working" and not late
    said = memory["transcript"] or memory["text"]
    out = {
        "id": memory["id"],
        "group_id": memory["group_id"],
        "author": {"id": memory["author_id"], "name": author["name"] or author["handle"]},
        "mine": mine,
        "kind": memory["kind"],
        "question": memory["question"],
        "lang": memory["lang"],
        "words": said,
        "title": memory["title"],
        "summary": memory["summary"],
        "source": memory["source"],
        "state": "working" if working else "ready",
        "visibility": memory["visibility"],
        "len": round(memory["len_s"]),
        "audio": memory["file"] is not None,
        "reply": memory["reply_to"] is not None,
        "at": memory["created_at"],
    }
    if mine and memory["visibility"] == "selected":
        members = policy.active_members(conn, memory["group_id"]) - policy.hidden(conn, user_id)
        rows = conn.execute(
            "SELECT u.id, u.name, u.handle FROM memory_to t JOIN app_user u ON u.id = t.user_id"
            " WHERE t.memory_id = ? ORDER BY u.name COLLATE NOCASE",
            (memory["id"],),
        )
        out["to"] = [
            {"id": r["id"], "name": r["name"] or r["handle"]} for r in rows if r["id"] in members
        ]
    return out


def _world(conn: Conn, memory) -> str | None:
    return conn.execute("SELECT world_id FROM grp WHERE id = ?", (memory["group_id"],)).fetchone()[
        "world_id"
    ]


def visible(conn: Conn, user_id: str, group_id: str | None, mine: bool) -> list:
    """Newest first, without replies."""
    rows = conn.execute(
        "SELECT * FROM memory WHERE reply_to IS NULL AND (? IS NULL OR group_id = ?)"
        " AND (author_id = ? OR (? = 0 AND visibility != 'private' AND group_id IN"
        " (SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0)))"
        " ORDER BY created_at DESC, rowid DESC",
        (group_id, group_id, user_id, int(mine), user_id),
    ).fetchall()
    return [row for row in rows if _open_to(conn, user_id, row)]


def _reader(conn: Conn, user, id: str) -> tuple[str, str]:
    memory = find(conn, user.id, id)
    return memory["transcript"] or memory["text"], memory["lang"]


words.register("memory", _reader)

"""Who may see a memory, and what of it.

A memory belongs to its author. "group" is for the courtyard's members now, "selected"
for the people named who are still members, "private" for its author alone. A reply is
seen by whoever may see the memory it answers. Everything else is 404. Only the author is
ever told who was chosen.
"""

from __future__ import annotations

import hashlib
import json
from datetime import timedelta

from koodu import clock, db, i18n, policy, words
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
    if memory is None or not _seen(conn, user_id, memory):
        raise ApiError(404)
    return memory


def _seen(conn: Conn, user_id: str, memory) -> bool:
    """A reply is for whoever may open the story it answers, however it is marked itself."""
    if memory["author_id"] == user_id:
        return True
    if memory["reply_to"] is None:
        return _open_to(conn, user_id, memory)
    story = conn.execute("SELECT * FROM memory WHERE id = ?", (memory["reply_to"],)).fetchone()
    return _open_to(conn, user_id, story) and memory["author_id"] not in policy.hidden(
        conn, user_id
    )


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
        "to_story": _story(conn, user_id, memory["reply_to"]),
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


def _story(conn: Conn, user_id: str, id: str | None) -> dict | None:
    """What a reply was said to, for someone who may open it."""
    row = id and conn.execute("SELECT * FROM memory WHERE id = ?", (id,)).fetchone()
    if not row or not _open_to(conn, user_id, row):
        return None
    return {"id": row["id"], "title": row["title"] or row["question"]}


def _world(conn: Conn, memory) -> str | None:
    return conn.execute("SELECT world_id FROM grp WHERE id = ?", (memory["group_id"],)).fetchone()[
        "world_id"
    ]


def visible(
    conn: Conn, user_id: str, group_id: str | None, mine: bool, replies: bool = False
) -> list:
    """Newest first: the stories, or with `replies` only what was said to them."""
    rows = conn.execute(
        f"SELECT * FROM memory WHERE reply_to IS {'NOT ' if replies else ''}NULL"
        " AND (? IS NULL OR group_id = ?)"
        " AND (author_id = ? OR (? = 0 AND visibility != 'private' AND group_id IN"
        " (SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0)))"
        " ORDER BY created_at DESC, rowid DESC",
        (group_id, group_id, user_id, int(mine), user_id),
    ).fetchall()
    return [row for row in rows if (_seen if replies else _open_to)(conn, user_id, row)]


def _reader(conn: Conn, user, id: str) -> tuple[str, str]:
    memory = find(conn, user.id, id)
    return memory["transcript"] or memory["text"], memory["lang"]


words.register("memory", _reader)


def asked(user, question: str) -> str:
    """Keep a question this person was asked, so the server can read it to them."""
    id = hashlib.sha256(f"{user.id}\n{question}".encode()).hexdigest()
    value = json.dumps({"user": user.id, "text": question}, ensure_ascii=False)
    with db.write() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO ai_cache(key, kind, value_or_file, created_at)"
            " VALUES (?, 'asked', ?, ?)",
            (id, value, clock.iso(clock.now(user.world_id))),
        )
    return id


def _question_words(conn: Conn, user, id: str):
    row = conn.execute(
        "SELECT value_or_file FROM ai_cache WHERE key = ? AND kind = 'asked'", (id,)
    ).fetchone()
    found = json.loads(row["value_or_file"]) if row else {}
    if found.get("user") != user.id:
        raise ApiError(404)
    return found["text"], "en"  # the questions are written in English


def _line_words(conn: Conn, user, id: str):
    """The fixed questions of "tell your story"."""
    if not id.startswith("ui.ask.") or id not in i18n.english():
        raise ApiError(404)
    return i18n.text(user.lang, id), user.lang if id in i18n.catalogue(user.lang) else "en"


words.register("asked", _question_words)
words.register("line", _line_words)

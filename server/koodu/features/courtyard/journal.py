"""Around the Courtyard: what a group's people shared and did, newest first.

It keeps nothing of its own. Every line is read from the message, moment, memory, game,
topic or event it is about, so a photograph shown here is the one in Moments, and deleting it there
takes it away here.

Names stand only beside what a person shared themselves. Private and selected memories are
left out, even for those who may open them. A quest names someone only when they asked for
it (`quest_told`), and a photo game only names who guessed right, to people who may know.
"""

from __future__ import annotations

from koodu import policy
from koodu.auth import User
from koodu.db import Conn
from koodu.features.memories import store
from koodu.features.moments import view
from koodu.features.throwback import routes as throwback

PAGE = 20
SMALL_GROUP = 3  # in a pair, "the quest was done" would say who did it
LATEST = "9999"


def page(conn: Conn, user: User, g: str, kind: str, before: str | None, n: int) -> dict:
    members = policy.active_members(conn, g)
    shown = members - policy.hidden(conn, user.id)
    names = {
        row["id"]: row["name"] or row["handle"]
        for row in conn.execute(
            "SELECT u.id, u.name, u.handle FROM app_user u JOIN member m ON m.user_id = u.id"
            " WHERE m.group_id = ?",
            (g,),
        )
    }
    until = before or LATEST

    def item(what: str, id: str, at: str, by: str | None = None, **more) -> dict:
        person = {"id": by, "name": names[by]} if by else None
        return {
            "id": f"{what}:{id}",
            "kind": what,
            "at": at,
            "by": person,
            "mine": by == user.id,
        } | more

    items: list[dict] = []
    if kind == "chat":  # the conversation has its own screen; the journal only counts it
        sql = (
            "SELECT * FROM group_message WHERE group_id = ? AND created_at < ?"
            " ORDER BY created_at DESC, rowid DESC"
        )
        for row in _take(conn, sql, (g, until), "user_id", shown, n):
            message = {"id": row["id"], "text": row["text"], "lang": row["lang"]}
            items.append(
                item("message", row["id"], row["created_at"], row["user_id"], message=message)
            )
    if kind in ("all", "moments", "chat"):
        sql = (
            "SELECT m.* FROM moment m JOIN moment_group x ON x.moment_id = m.id"
            " WHERE x.group_id = ? AND m.created_at < ? ORDER BY m.created_at DESC"
        )
        for row in _take(conn, sql, (g, until), "owner_id", shown, n):
            replies = conn.execute(
                "SELECT user_id FROM moment_reply WHERE moment_id = ? AND group_id = ?",
                (row["id"], g),
            )
            count = sum(reply["user_id"] in shown for reply in replies)
            card = view.card(conn, row, user.id) | {"replies": count}
            items.append(item("moment", row["id"], row["created_at"], row["owner_id"], moment=card))
    if kind in ("all", "memories", "chat"):
        sql = (
            "SELECT * FROM memory WHERE group_id = ? AND visibility = 'group'"
            " AND reply_to IS NULL AND state = 'ready' AND created_at < ?"
            " ORDER BY created_at DESC"
        )
        for row in _take(conn, sql, (g, until), "author_id", shown, n):
            replies = conn.execute("SELECT author_id FROM memory WHERE reply_to = ?", (row["id"],))
            count = sum(reply["author_id"] in shown for reply in replies)
            story = store.shape(conn, user.id, row) | {"replies": count}
            items.append(
                item("memory", row["id"], row["created_at"], row["author_id"], memory=story)
            )
    if kind in ("all", "activities"):
        sql = (
            "SELECT * FROM game WHERE group_id = ? AND clues_json != '[]' AND created_at < ?"
            " ORDER BY created_at DESC"
        )
        for row in _take(conn, sql, (g, until), "owner_id", shown, n):
            play = throwback._shape(conn, user, row)
            result = {
                "id": row["id"],
                "answer": play.get("answer"),
                "right": [guess["name"] for guess in play.get("right", [])],
            }
            items.append(item("game", row["id"], row["created_at"], row["owner_id"], game=result))
        sql = "SELECT * FROM topic WHERE group_id = ? AND shared_at < ? ORDER BY shared_at DESC"
        for row in _take(conn, sql, (g, until), "user_id", shown, n):
            # The title never gives the answer away.
            topic = {"id": row["id"], "title": row["title"], "lang": row["lang"]}
            items.append(item("topic", row["id"], row["shared_at"], row["user_id"], topic=topic))
        sql = (
            "SELECT * FROM event WHERE group_id = ? AND kind = 'quest_told' AND created_at < ?"
            " ORDER BY created_at DESC"
        )
        told = _take(conn, sql, (g, until), "actor_id", shown, n)
        items += [
            item("quest_told", str(row["id"]), row["created_at"], row["actor_id"]) for row in told
        ]
        kinds = ["bloom", "stage", "call", "elder_note", "plant"]
        if len(members) >= SMALL_GROUP:
            kinds.append("quest")
        marks = ",".join("?" * len(kinds))
        named = {row["local_date"] for row in told}
        # One line a day for each kind, however often it happened.
        for row in conn.execute(
            "SELECT * FROM (SELECT kind, local_date, MAX(created_at) AS at FROM event"
            f" WHERE group_id = ? AND kind IN ({marks}) GROUP BY kind, local_date)"
            " WHERE at < ? ORDER BY at DESC LIMIT ?",
            (g, *kinds, until, n + 1),
        ):
            if row["kind"] != "quest" or row["local_date"] not in named:
                items.append(item(row["kind"], row["local_date"], row["at"]))
    items.sort(key=lambda one: one["at"] or "", reverse=True)
    return {"items": items[:n], "more": len(items) > n}


def unread(conn: Conn, user: User, g: str, since: str) -> int:
    """How many messages by others are newer than `since`. Only the asker's own browser knows
    how far they have read; nothing about it is kept here."""
    shown = policy.active_members(conn, g) - policy.hidden(conn, user.id) - {user.id}
    rows = conn.execute(
        "SELECT user_id FROM group_message WHERE group_id = ? AND created_at > ?", (g, since)
    )
    return sum(row["user_id"] in shown for row in rows)


def _take(conn: Conn, sql: str, args: tuple, who: str, shown: set, n: int) -> list:
    """The first n + 1 by people this person sees, so that a page is never short because of
    someone they have hidden."""
    found = []
    for row in conn.execute(sql, args):
        if row[who] in shown:
            found.append(row)
            if len(found) > n:
                break
    return found

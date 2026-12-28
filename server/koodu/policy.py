"""Who may see and receive what. Something you may not see is 404, not 403."""

from __future__ import annotations

from koodu.db import Conn
from koodu.errors import ApiError

MAX_MEMBERS = 20


def active_members(db: Conn, group_id: str) -> set[str]:
    rows = db.execute(
        "SELECT user_id FROM member WHERE group_id = ? AND left_at IS NULL AND removed = 0",
        (group_id,),
    )
    return {row["user_id"] for row in rows}


def is_member(db: Conn, group_id: str, user_id: str) -> bool:
    return user_id in active_members(db, group_id)


def names(db: Conn, group_id: str, but: set[str] = frozenset()) -> list[str]:
    """What the group's people are called, for hearing names right in speech."""
    marks = db.execute(
        "SELECT u.id, u.name FROM member m JOIN app_user u ON u.id = m.user_id"
        " WHERE m.group_id = ? AND m.left_at IS NULL AND m.removed = 0 ORDER BY m.joined_at",
        (group_id,),
    )
    return [row["name"] for row in marks if row["name"] and row["id"] not in but]


def require_group(db: Conn, user_id: str, group_id: str):
    """The group row, or 404 for anyone who is not an active member."""
    row = db.execute("SELECT * FROM grp WHERE id = ?", (group_id,)).fetchone()
    if row is None or not is_member(db, group_id, user_id):
        raise ApiError(404)
    return row


def hidden(db: Conn, user_id: str) -> set[str]:
    """Blocked either way: leave them out of lists and names."""
    rows = db.execute(
        "SELECT blocked_id AS other FROM block WHERE user_id = ?"
        " UNION SELECT user_id AS other FROM block WHERE blocked_id = ?",
        (user_id, user_id),
    )
    return {row["other"] for row in rows}


def recipients(db: Conn, sender_id: str, group_ids) -> set[str]:
    """Distinct active members of the groups, minus the sender and blocks either way."""
    out: set[str] = set()
    for group_id in group_ids:
        out |= active_members(db, group_id)
    return out - {sender_id} - hidden(db, sender_id)


def near(db: Conn, user_id: str) -> set[str]:
    """Everyone who shares a group with this person now, blocks either way left out."""
    rows = db.execute(
        "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
        (user_id,),
    )
    return recipients(db, user_id, [row["group_id"] for row in rows])


def can_see(db: Conn, viewer_id: str, kind: str, id: str) -> bool:
    """kind: photo | reply | story | elder | wrapped | group."""

    def one(sql: str, *args):
        return db.execute(sql, args).fetchone()

    blocked = hidden(db, viewer_id)
    if kind == "group":
        return is_member(db, id, viewer_id)
    if kind == "photo":
        photo = one("SELECT owner_id FROM photo WHERE id = ?", id)
        if photo is None or photo["owner_id"] in blocked:
            return False
        if photo["owner_id"] == viewer_id:
            return True
        return (
            one(
                "SELECT 1 FROM photo_view WHERE photo_id = ? AND viewer_id = ? AND gone_at IS NULL",
                id,
                viewer_id,
            )
            is not None
        )
    if kind == "reply":
        reply = one("SELECT sender_id, recipient_id FROM reply WHERE id = ?", id)
        if reply is None:
            return False
        pair = {reply["sender_id"], reply["recipient_id"]}
        return viewer_id in pair and not (pair & blocked)
    if kind == "story":
        story = one("SELECT author_id, week FROM story WHERE id = ?", id)
        if story is None or story["author_id"] in blocked:
            return False
        if story["author_id"] == viewer_id:
            return True
        delivered = one(
            "SELECT 1 FROM story_delivery WHERE story_id = ? AND viewer_id = ?", id, viewer_id
        )
        # Received stories stay locked until the viewer has answered that week (R17).
        answered = one(
            "SELECT 1 FROM story WHERE author_id = ? AND week = ?", viewer_id, story["week"]
        )
        return delivered is not None and answered is not None
    if kind == "elder":  # an ElderNote id
        note = one("SELECT group_id FROM elder_note WHERE id = ?", id)
        return note is not None and is_member(db, note["group_id"], viewer_id)
    if kind == "wrapped":  # the group id: the latest week's wrapped
        week = one(
            "SELECT week_start FROM wrapped WHERE group_id = ? ORDER BY week_start DESC LIMIT 1", id
        )
        if week is None or not is_member(db, id, viewer_id):
            return False
        return (
            one(
                "SELECT 1 FROM wrapped_viewer"
                " WHERE group_id = ? AND week_start = ? AND user_id = ?",
                id,
                week["week_start"],
                viewer_id,
            )
            is not None
        )
    return False

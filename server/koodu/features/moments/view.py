"""Who may see a moment, and what they are shown.

A moment is shown under a group only while both the person and the sender are in it. That
it was also sent somewhere else is told to its sender only, so the totals a person sees
are of people they share the moment's group with. Who reacted or looked is never returned.
"""

from __future__ import annotations

from koodu import policy
from koodu.db import Conn
from koodu.errors import ApiError

KINDS = ("love", "laugh")
MOST = 30  # moments shown for one group


def groups_of(conn: Conn, moment_id: str) -> list[str]:
    rows = conn.execute("SELECT group_id FROM moment_group WHERE moment_id = ?", (moment_id,))
    return [row["group_id"] for row in rows]


def shared(conn: Conn, moment, viewer_id: str) -> list[str]:
    """The moment's groups that the viewer and the sender are both in now."""
    both = {viewer_id, moment["owner_id"]}
    return [g for g in groups_of(conn, moment["id"]) if both <= policy.active_members(conn, g)]


def require(conn: Conn, moment_id: str, viewer_id: str):
    """The moment, or 404. The sender always reaches their own."""
    row = conn.execute("SELECT * FROM moment WHERE id = ?", (moment_id,)).fetchone()
    if row is None:
        raise ApiError(404)
    if row["owner_id"] != viewer_id and (
        row["owner_id"] in policy.hidden(conn, viewer_id) or not shared(conn, row, viewer_id)
    ):
        raise ApiError(404)
    return row


def card(conn: Conn, moment, viewer_id: str) -> dict:
    mine = moment["owner_id"] == viewer_id
    who = conn.execute(
        "SELECT name, handle FROM app_user WHERE id = ?", (moment["owner_id"],)
    ).fetchone()
    around: set[str] = {viewer_id}
    for group_id in shared(conn, moment, viewer_id):
        around |= policy.active_members(conn, group_id)
    around -= policy.hidden(conn, viewer_id)
    rows = conn.execute(
        "SELECT user_id, kind FROM moment_react WHERE moment_id = ?", (moment["id"],)
    ).fetchall()
    path = f"/api/moments/{moment['id']}"
    out = {
        "id": moment["id"],
        "from": {"id": moment["owner_id"], "name": who["name"] or who["handle"]},
        "mine": mine,
        "at": moment["created_at"],
        "lang": moment["lang"],
        "caption": moment["caption"],
        "transcript": moment["transcript"],
        "source": moment["source"],
        "image_url": f"{path}/image",
        "voice_url": f"{path}/voice" if moment["voice_file"] else None,
        "voice_len": moment["voice_len"],
        "counts": {k: sum(r["kind"] == k and r["user_id"] in around for r in rows) for k in KINDS},
        "my": {k: any(r["kind"] == k and r["user_id"] == viewer_id for r in rows) for k in KINDS},
        "new": not mine
        and conn.execute(
            "SELECT 1 FROM moment_seen WHERE moment_id = ? AND user_id = ?",
            (moment["id"], viewer_id),
        ).fetchone()
        is None,
    }
    if mine:
        names = conn.execute(
            "SELECT g.name FROM moment_group mg JOIN grp g ON g.id = mg.group_id"
            " WHERE mg.moment_id = ?",
            (moment["id"],),
        )
        out["groups"] = [row["name"] for row in names]
    return out


def in_group(conn: Conn, group_id: str, viewer_id: str, at: str | None = None) -> list[dict]:
    """The latest, newest first, or those around the moment `at` when it is older than that.
    The caller has checked that the viewer is in the group."""
    hidden = policy.hidden(conn, viewer_id)
    rows = conn.execute(
        "SELECT m.* FROM moment m JOIN moment_group mg ON mg.moment_id = m.id"
        " JOIN member b ON b.group_id = mg.group_id AND b.user_id = m.owner_id"
        "  AND b.left_at IS NULL AND b.removed = 0"
        " WHERE mg.group_id = ? ORDER BY m.created_at DESC, m.rowid DESC",
        (group_id,),
    )
    seen = [row for row in rows if row["owner_id"] not in hidden]
    place = next((n for n, row in enumerate(seen) if row["id"] == at), 0)
    first = place - MOST // 2 if place >= MOST else 0
    counts: dict[str, int] = {}
    for reply in conn.execute(
        "SELECT moment_id, user_id FROM moment_reply WHERE group_id = ?", (group_id,)
    ):
        if reply["user_id"] not in hidden:
            counts[reply["moment_id"]] = counts.get(reply["moment_id"], 0) + 1
    return [
        card(conn, row, viewer_id) | {"replies": counts.get(row["id"], 0)}
        for row in seen[first : first + MOST]
    ]

"""What happened while a person was away, in at most four lines. Only what they may open."""

from __future__ import annotations

from datetime import timedelta

from fastapi import APIRouter, Depends

from koodu import clock, db, policy
from koodu.auth import User, current_user

router = APIRouter()
MOST = 4
LONGEST = timedelta(days=7)


@router.get("/away")
def away(since: str | None = None, user: User = Depends(current_user)):
    """`since` is when this browser last put the summary away. Nothing is stored about it."""
    now = clock.now(user.world_id)
    try:
        start = max(clock.parse(since), now - LONGEST) if since else now - timedelta(days=2)
    except ValueError:
        start = now - timedelta(days=2)
    items = []
    with db.read() as conn:
        hidden = policy.hidden(conn, user.id)
        groups = conn.execute(
            "SELECT g.id, g.name, m.joined_at FROM grp g JOIN member m ON m.group_id = g.id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (user.id,),
        ).fetchall()
        for group in groups:
            g = group["id"]
            shown = policy.active_members(conn, g) - hidden - {user.id}

            def add(kind: str, at: str, weight: int, group=group, **more):
                items.append(
                    {"kind": kind, "group_id": group["id"], "group": group["name"], "at": at}
                    | more
                    | {"_": weight}
                )

            for row in conn.execute(
                "SELECT m.id, m.author_id, m.title, m.kind, m.created_at, u.name, u.handle"
                " FROM memory m JOIN app_user u ON u.id = m.author_id WHERE m.group_id = ?"
                " AND m.visibility = 'group' AND m.state = 'ready' AND m.reply_to IS NULL"
                " AND m.created_at > ? ORDER BY m.created_at DESC",
                (g, clock.iso(start)),
            ):
                if row["author_id"] in shown:
                    who = row["name"] or row["handle"]
                    add(
                        "memory",
                        row["created_at"],
                        0,
                        name=who,
                        ref=row["id"],
                        voice=row["kind"] == "voice",
                    )
                    break
            # Someone who came after them. It is on the People page too, and is a reason to ring.
            for row in conn.execute(
                "SELECT m.user_id, m.joined_at, u.name, u.handle FROM member m"
                " JOIN app_user u ON u.id = m.user_id WHERE m.group_id = ? AND m.joined_at > ?"
                " AND m.joined_at > ? AND u.setup_done = 1 ORDER BY m.joined_at DESC",
                (g, clock.iso(start), group["joined_at"]),
            ):
                if row["user_id"] in shown:
                    who = row["name"] or row["handle"]
                    add("joined", row["joined_at"], -1, name=who, ref=row["user_id"])
                    break
            fresh = [
                row
                for row in conn.execute(
                    "SELECT m.owner_id, m.created_at FROM moment m JOIN moment_group x"
                    " ON x.moment_id = m.id WHERE x.group_id = ? AND m.created_at > ?"
                    " AND NOT EXISTS (SELECT 1 FROM moment_seen s WHERE s.moment_id = m.id"
                    " AND s.user_id = ?) ORDER BY m.created_at DESC",
                    (g, clock.iso(start), user.id),
                )
                if row["owner_id"] in shown
            ]
            if fresh:
                add("moments", fresh[0]["created_at"], 1, n=len(fresh))
            for kind in ("bloom", "stage"):
                row = conn.execute(
                    "SELECT MAX(created_at) AS at FROM event WHERE group_id = ? AND kind = ?"
                    " AND created_at > ?",
                    (g, kind, clock.iso(start)),
                ).fetchone()
                if row["at"]:
                    add(kind, row["at"], 2)
                    break
    # One line of each kind first, so that a busy courtyard does not hide a quiet one.
    items.sort(key=lambda i: i["at"], reverse=True)
    items.sort(key=lambda i: i["_"])
    seen: dict[str, int] = {}
    for item in items:
        seen[item["group_id"]] = seen.get(item["group_id"], 0) + 1
        item["_"] = seen[item["group_id"]]
    items.sort(key=lambda i: i["_"])
    return {
        "now": clock.iso(now),
        "items": [{k: v for k, v in i.items() if k != "_"} for i in items[:MOST]],
    }

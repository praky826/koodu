"""The courtyard: what a group says about itself, and what was shared there lately.

The timeline holds only what its author chose to share with the whole group, and things
that belong to everyone. It never says who took part in, opened or skipped anything.
"""

from __future__ import annotations

import json

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field

from koodu import db, policy, stream
from koodu.auth import User, current_user
from koodu.errors import ApiError

router = APIRouter()

INTERESTS = (
    "family memories",
    "photography",
    "food",
    "games",
    "music",
    "technology",
    "fitness",
    "films",
    "gardening",
    "travel",
    "festivals",
    "cricket",
)
MOST = 6
SHOWN = 20
SMALL_GROUP = 3  # in a pair, "the quest was done" would say who did it


class About(BaseModel):
    about: str = Field("", max_length=200)
    interests: list[str] = Field(default_factory=list, max_length=MOST)


def _about(conn, g: str) -> dict:
    row = conn.execute("SELECT * FROM group_about WHERE group_id = ?", (g,)).fetchone()
    return {
        "about": row["about"] if row else "",
        "interests": json.loads(row["interests_json"]) if row else [],
        "choices": INTERESTS,
    }


@router.get("/groups/{g}/about")
def get_about(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        return _about(conn, g)


@router.put("/groups/{g}/about")
def put_about(g: str, body: About, user: User = Depends(current_user)):
    if not set(body.interests) <= set(INTERESTS):
        raise ApiError(400)
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        conn.execute(
            "INSERT OR REPLACE INTO group_about(group_id, about, interests_json) VALUES (?, ?, ?)",
            (g, " ".join(body.about.split()), json.dumps(list(dict.fromkeys(body.interests)))),
        )
        stream.hint(policy.active_members(conn, g), "plant", g)
        return _about(conn, g)


SHARED = {
    "moment": "SELECT m.id, m.owner_id AS by, m.caption AS title, m.lang, m.created_at"
    " FROM moment m JOIN moment_group x ON x.moment_id = m.id WHERE x.group_id = ?",
    "memory": "SELECT id, author_id AS by, title, lang, created_at FROM memory"
    " WHERE group_id = ? AND visibility = 'group' AND reply_to IS NULL AND state = 'ready'",
    # The title never gives the answer away.
    "topic": "SELECT id, user_id AS by, title, lang, shared_at AS created_at FROM topic"
    " WHERE group_id = ? AND shared_at IS NOT NULL",
    "game": "SELECT id, owner_id AS by, '' AS title, lang, created_at FROM game WHERE group_id = ?",
}


@router.get("/groups/{g}/timeline")
def timeline(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        members = policy.active_members(conn, g)
        shown = members - policy.hidden(conn, user.id)
        names = {
            r["id"]: r["name"] or r["handle"]
            for r in conn.execute(
                "SELECT u.id, u.name, u.handle FROM app_user u JOIN member m ON m.user_id = u.id"
                " WHERE m.group_id = ?",
                (g,),
            )
        }
        items = []
        for kind, sql in SHARED.items():
            for row in conn.execute(f"{sql} ORDER BY created_at DESC LIMIT ?", (g, 2 * SHOWN)):
                if row["by"] in shown:
                    items.append(
                        {
                            "id": f"{kind}:{row['id']}",
                            "kind": kind,
                            "ref_id": row["id"],
                            "at": row["created_at"],
                            "title": row["title"] or "",
                            "lang": row["lang"],
                            "name": names[row["by"]],
                            "mine": row["by"] == user.id,
                        }
                    )
        kinds = ["bloom", "stage", "call", "elder_note", "plant", "played"]
        if len(members) >= SMALL_GROUP:
            kinds.append("quest")
        marks = ",".join("?" * len(kinds))
        # One line a day for each kind, however often it happened.
        for row in conn.execute(
            f"SELECT kind, local_date, MAX(created_at) AS at FROM event WHERE group_id = ?"
            f" AND kind IN ({marks}) GROUP BY kind, local_date ORDER BY at DESC LIMIT ?",
            (g, *kinds, SHOWN),
        ):
            items.append(
                {
                    "id": f"{row['kind']}:{row['local_date']}",
                    "kind": row["kind"],
                    "ref_id": None,
                    "at": row["at"],
                    "title": "",
                    "lang": "en",
                    "name": None,
                    "mine": False,
                }
            )
    items.sort(key=lambda item: item["at"] or "", reverse=True)
    return items[:SHOWN]

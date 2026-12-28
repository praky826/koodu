"""Today's quest: one small thing a group can do, the same for everyone in it.

Answers carry only the caller's own state. Nobody is told who did, started or skipped it.
"""

from __future__ import annotations

import asyncio
import json
import random
from collections import Counter, defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends

from koodu import ai, clock, db, events, policy, quests, stream, words
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.ids import new_id

router = APIRouter()

RECENT = timedelta(days=14)
SMALL_GROUP = 3  # below this, "someone did it" would say who
_making: dict[str, asyncio.Lock] = defaultdict(asyncio.Lock)


def _about(conn: Conn, group) -> dict:
    """What the AI may know: what the group wrote about itself, and kinds of activity.
    Never a private word."""
    gid = group["id"]
    row = conn.execute("SELECT * FROM group_about WHERE group_id = ?", (gid,)).fetchone()
    since = clock.iso(clock.now(group["world_id"]) - RECENT)
    kinds = conn.execute(
        "SELECT DISTINCT kind FROM event WHERE group_id = ? AND created_at > ? ORDER BY kind",
        (gid, since),
    )
    return {
        "type": group["type"],
        "size": str(len(policy.active_members(conn, gid))),
        "about": row["about"] if row else "",
        "interests": json.loads(row["interests_json"]) if row else [],
        "recent": [r["kind"] for r in kinds],
    }


def _language(conn: Conn, group_id: str) -> str:
    """What most people in the group read Koodu in; the first to join settles a tie."""
    rows = conn.execute(
        "SELECT u.lang FROM member m JOIN app_user u ON u.id = m.user_id WHERE m.group_id = ?"
        " AND m.left_at IS NULL AND m.removed = 0 ORDER BY m.joined_at, m.rowid",
        (group_id,),
    )
    found = Counter(row["lang"] for row in rows).most_common(1)
    return found[0][0] if found else "en"


def _in(lang: str, quest: dict) -> dict:
    """A sample is shown in the reader's language when all of it has been translated."""
    texts = [quest["title"], quest.get("body"), quest.get("why"), *quest.get("steps", [])]
    said = {text: ai.sample_words(text, lang) for text in texts if text}
    if quest.get("lang", "en") == lang or not all(said.values()):
        return quest
    told = {key: said.get(quest[key], "") for key in ("title", "body", "why") if key in quest}
    if "steps" in quest:
        told["steps"] = [said[step] for step in quest["steps"]]
    return quest | told | {"lang": lang}


def _ideas(quest, group_type: str, lang: str) -> list[dict]:
    """Two smaller ideas, the same all day. They are written by people, not by AI."""
    pool = [
        q
        for q in make.samples()["quests"]
        if {group_type, make.kin(group_type)} & set(q["for"])
        and q["title"] != quest["title"]
        and q["action"] != "done"
    ]
    random.Random(quest["id"]).shuffle(pool)
    chosen: list[dict] = []
    for idea in pool:
        if idea["action"] not in {quest["action"], *(c["action"] for c in chosen)}:
            chosen.append(_in(lang, {k: idea[k] for k in ("title", "minutes", "action")}))
    return chosen[:2]


def _shape(conn: Conn, quest, group, user: User) -> dict:
    mine = conn.execute(
        "SELECT state FROM quest_part WHERE quest_id = ? AND user_id = ?", (quest["id"], user.id)
    ).fetchone()
    done = conn.execute(
        "SELECT 1 FROM quest_part WHERE quest_id = ? AND state = 'done'", (quest["id"],)
    ).fetchone()
    big = len(policy.active_members(conn, group["id"])) >= SMALL_GROUP
    words = {key: quest[key] for key in ("title", "body", "why", "lang")}
    words["steps"] = json.loads(quest["steps_json"])
    return {
        "id": quest["id"],
        **(_in(user.lang, words) if quest["source"] == "fake" else words),
        "minutes": quest["minutes"],
        "action": quest["action"],
        "source": quest["source"],
        "state": mine["state"] if mine else "open",
        "group_did": bool(done) and big,
        "ideas": _ideas(quest, group["type"], user.lang),
    }


async def _today(g: str, user: User) -> None:
    """Makes today's quest when there is none. No transaction is open while the AI works."""
    with db.read() as conn:
        policy.require_group(conn, user.id, g)
        if quests.today(conn, g):
            return
    async with _making[g]:
        with db.read() as conn:
            group = policy.require_group(conn, user.id, g)
            if quests.today(conn, g):
                return
            about = _about(conn, group)
            lang = _language(conn, g)
            past = conn.execute(
                "SELECT title FROM quest WHERE group_id = ? ORDER BY local_date DESC LIMIT 20", (g,)
            )
            avoid = [r["title"] for r in past]
        made = await make.quest(about, avoid, ai.Ctx("quest", user.id, user.world_id), lang)
        quest = made.value
        with db.write() as conn:
            conn.execute(
                "INSERT OR IGNORE INTO quest(id, group_id, local_date, title, body, why,"
                " steps_json, minutes, action, lang, source, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (
                    new_id(),
                    g,
                    clock.local_date(group["world_id"], group["tz"]).isoformat(),
                    quest["title"],
                    quest["body"],
                    quest["why"],
                    json.dumps(quest["steps"], ensure_ascii=False),
                    quest["minutes"],
                    quest["action"],
                    quest.get("lang", "en"),
                    made.source,
                    clock.iso(clock.now(group["world_id"])),
                ),
            )
    _making.pop(g, None)


def _title(quest, lang: str) -> dict:
    words = {"title": quest["title"], "lang": quest["lang"]}
    return _in(lang, words) if quest["source"] == "fake" else words


@router.get("/quests/today")
def todays(user: User = Depends(current_user)):
    """Quests already made today in my groups, with my own state. It never makes one, so
    opening Home costs nothing."""
    with db.read() as conn:
        mine = conn.execute(
            "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
            (user.id,),
        ).fetchall()
        out = []
        for row in mine:
            quest = quests.today(conn, row["group_id"])
            if quest is None:
                continue
            part = conn.execute(
                "SELECT state FROM quest_part WHERE quest_id = ? AND user_id = ?",
                (quest["id"], user.id),
            ).fetchone()
            out.append(
                {
                    "group_id": row["group_id"],
                    **_title(quest, user.lang),
                    "source": quest["source"],
                    "action": quest["action"],
                    "state": part["state"] if part else "open",
                }
            )
        return out


@router.get("/groups/{g}/quest")
async def get_quest(g: str, user: User = Depends(current_user)):
    await _today(g, user)
    with db.read() as conn:
        group = policy.require_group(conn, user.id, g)
        return _shape(conn, quests.today(conn, g), group, user)


@router.post("/groups/{g}/quest/{step}")
async def move(g: str, step: str, user: User = Depends(current_user)):
    """start | done | skip | undo-skip. Skipping costs nothing and can be undone."""
    if step not in ("start", "done", "skip", "undo-skip"):
        raise ApiError(404)
    await _today(g, user)
    with db.write() as conn:
        group = policy.require_group(conn, user.id, g)
        quest = quests.today(conn, g)
        if step == "done":
            if quests.finish(conn, quest, user.id):
                stream.hint(policy.active_members(conn, g), "plant", g)
        elif step == "undo-skip":
            conn.execute(
                "DELETE FROM quest_part WHERE quest_id = ? AND user_id = ? AND state = 'skipped'",
                (quest["id"], user.id),
            )
        else:
            conn.execute(
                "INSERT INTO quest_part(quest_id, user_id, state, at) VALUES (?, ?, ?, ?)"
                " ON CONFLICT(quest_id, user_id) DO UPDATE SET state = excluded.state,"
                " at = excluded.at WHERE quest_part.state != 'done'",
                (
                    quest["id"],
                    user.id,
                    "doing" if step == "start" else "skipped",
                    clock.iso(clock.now(group["world_id"])),
                ),
            )
        return _shape(conn, quest, group, user)


@router.post("/groups/{g}/quest-told", status_code=204)
def tell(g: str, user: User = Depends(current_user)):
    """The only way a name is ever put beside a quest: the person who did it asks for it."""
    with db.write() as conn:
        policy.require_group(conn, user.id, g)
        quest = quests.today(conn, g)
        part = (
            quest
            and conn.execute(
                "SELECT 1 FROM quest_part WHERE quest_id = ? AND user_id = ? AND state = 'done'",
                (quest["id"], user.id),
            ).fetchone()
        )
        if not part:
            raise ApiError(409)
        told = conn.execute(
            "SELECT 1 FROM event WHERE kind = 'quest_told' AND ref_id = ? AND actor_id = ?",
            (quest["id"], user.id),
        ).fetchone()
        if not told:
            events.record(conn, g, "quest_told", user.id, quest["id"])
            stream.hint(policy.active_members(conn, g), "plant", g)


def _words(conn: Conn, user: User, id: str) -> tuple[str, str]:
    """`id` alone is the title and the line under it; `id~all` has the steps too."""
    quest_id, _, part = id.partition("~")
    quest = conn.execute("SELECT * FROM quest WHERE id = ?", (quest_id,)).fetchone()
    if quest is None:
        raise ApiError(404)
    policy.require_group(conn, user.id, quest["group_id"])
    lines = [f"{quest['title']}.", quest["body"]]
    if part:
        lines += json.loads(quest["steps_json"])
    return "\n".join(line for line in lines if line), quest["lang"]


words.register("quest", _words)

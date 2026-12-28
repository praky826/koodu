"""Koodu Connect: finding something two people both love talking about.

What it may use: the interests a person picked, and the same interest of someone in the same
courtyard who has said yes to being matched. Never a private word, a photo, a name or a guess.
Interests of someone who has not said yes are never read into an answer.

Topics come from `content/topics.en.json`, written by people, and are marked as samples
(`source` "fake"). When Sarvam is connected, `draft` is the one place to write new ones, and
`happenings` the one place to add verified events. What the team writes for this week
(`this_week`, `source` "koodu") comes before both.
"""

from __future__ import annotations

import json
import random
from functools import cache

from koodu import clock, config, policy
from koodu.db import Conn
from koodu.features.connect import happenings, this_week
from koodu.ids import new_id

CATEGORIES = (
    "cricket",
    "films",
    "music",
    "food",
    "photography",
    "travel",
    "technology",
    "fitness",
    "nature",
    "history",
    "science",
    "festivals",
    "stories",
    "news",
    "games",
)
ALTERNATIVES = 2


@cache
def bank() -> dict[str, list[dict]]:
    path = config.ROOT / "content" / "topics.en.json"
    return json.loads(path.read_text(encoding="utf-8"))["topics"]


def profile(conn: Conn, user_id: str) -> dict:
    row = conn.execute("SELECT * FROM interest_profile WHERE user_id = ?", (user_id,)).fetchone()
    return {
        "interests": json.loads(row["interests_json"]) if row else {},
        "own": json.loads(row["own_json"]) if row else [],
        "share": bool(row and row["share"]),
        "suggest": bool(row["suggest"]) if row else True,
    }


def _matches(conn: Conn, user_id: str, group_id: str, mine: dict) -> list[tuple[str, str]]:
    """(category, person) for people of this courtyard who share their interests."""
    others = policy.active_members(conn, group_id) - policy.hidden(conn, user_id) - {user_id}
    found = []
    for person in sorted(others):
        theirs = profile(conn, person)
        if theirs["share"]:
            found += [(c, person) for c in theirs["interests"] if c in mine]
    return found


def draft(conn: Conn, category: str, used: set[str], pick: random.Random, now) -> dict | None:
    """One topic about `category` that this person has not had here yet."""
    pool = [t for t in bank().get(category, []) if t["key"] not in used]
    if not pool:
        return None
    topic = dict(pick.choice(pool)) | {"category": category, "happening": None, "source": "fake"}
    event = next(iter(happenings.current(conn, [category], now)), None)
    if event:  # a verified event leads; the starter stays a question, not a claim
        topic |= {"title": event["title"], "body": event["said"], "happening": event["id"]}
    return topic


def _now(mine: dict, shared: list, used: set[str], today: str) -> tuple[dict, str | None] | None:
    """(topic, who also likes it) from this week's list, in the team's order."""
    for item in this_week.showing(today):
        liked = [c for c in item["categories"] if c in mine and c in CATEGORIES]
        if item["key"] in used or not liked:
            continue
        category, person = next((m for m in shared if m[0] in liked), (liked[0], None))
        return item | {"category": category, "happening": None, "source": "koodu"}, person
    return None


def suggest(conn: Conn, user, group, today: str) -> dict | None:
    """Make and keep the next topic for this person here, or None when there is no more."""
    gid = group["id"]
    mine = profile(conn, user.id)["interests"]
    if not mine:
        return None
    past = conn.execute(
        "SELECT key, category, with_id FROM topic WHERE user_id = ? AND group_id = ?"
        " ORDER BY created_at DESC, rowid DESC",
        (user.id, gid),
    ).fetchall()
    used = {r["key"] for r in past}
    lately = [(r["category"], r["with_id"]) for r in past[:6]]
    pick = random.Random(f"{user.id}{gid}{today}{len(past)}")
    shared = _matches(conn, user.id, gid, mine)
    pick.shuffle(shared)
    # Someone else and something else each time, before anything is repeated.
    shared.sort(key=lambda m: (m in lately) * 2 + any(m[0] == c for c, _ in lately[:2]))
    alone: list[tuple[str, str | None]] = [(c, None) for c in mine]
    pick.shuffle(alone)
    now = clock.now(group["world_id"])
    current = _now(mine, shared, used, today)
    drafts = ((draft(conn, c, used, pick, now), person) for c, person in [*shared, *alone])
    for made, person in [current] if current else drafts:
        if made is None:
            continue
        id = new_id()
        conn.execute(
            "INSERT INTO topic(id, user_id, group_id, with_id, key, category, title, body,"
            " starter, follow_json, action, happening_id, source, local_date, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                id,
                user.id,
                gid,
                person,
                made["key"],
                made["category"],
                made["title"],
                made["body"],
                made["starter"],
                json.dumps(made["follow"], ensure_ascii=False),
                made["action"],
                made["happening"],
                made["source"],
                today,
                clock.iso(now),
            ),
        )
        return conn.execute("SELECT * FROM topic WHERE id = ?", (id,)).fetchone()
    return None


def shape(conn: Conn, topic, viewer_id: str) -> dict:
    """As the person it was made for sees it, or, once shared, as their courtyard does: then
    without who else likes it."""
    mine = topic["user_id"] == viewer_id
    out = {k: topic[k] for k in ("id", "group_id", "category", "title", "body", "starter")}
    out |= {k: topic[k] for k in ("action", "lang", "source")}
    if out["action"] == "game":  # kept from when there were games
        out["action"] = "memory"
    out |= {
        "follow": json.loads(topic["follow_json"]),
        "mine": mine,
        "shared": topic["shared_at"] is not None,
        "with": None,
        "reference": None,
        "now": topic["source"] == "koodu",
    }
    if mine:
        out["state"] = topic["state"]
        person = topic["with_id"]
        # Asked again each time: they may have left, or changed their mind.
        if (
            person
            and person in policy.active_members(conn, topic["group_id"])
            and person not in policy.hidden(conn, viewer_id)
        ):
            theirs = profile(conn, person)
            if theirs["share"] and topic["category"] in theirs["interests"]:
                row = conn.execute(
                    "SELECT name, handle FROM app_user WHERE id = ?", (person,)
                ).fetchone()
                out["with"] = row["name"] or row["handle"]
    if out["now"]:
        item = this_week.find(topic["key"])
        if item and item.get("url"):
            out["reference"] = {"source": item["source"], "url": item["url"]}
    if topic["happening_id"]:
        event = conn.execute(
            "SELECT source, url, retrieved_at FROM happening WHERE id = ?", (topic["happening_id"],)
        ).fetchone()
        out["reference"] = dict(event) if event else None
    return out

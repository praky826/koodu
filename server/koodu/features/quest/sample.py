"""The demo's quests, what each group likes, and the days that grew the plants."""

from __future__ import annotations

import json
from datetime import timedelta

from koodu import clock, growth
from koodu.ai import make
from koodu.features.demo.sample import ZONE
from koodu.ids import new_id

GROUPS = {
    "family": (
        "Four generations of opinions, one house in Chennai.",
        ["family memories", "food", "cricket"],
        "Ask Thatha Raghavan about his favourite childhood game.",
    ),
    "college": (
        "Same hostel room, same mess food, different cities now.",
        ["technology", "music", "films"],
        "Share one unexpected thing that happened today.",
    ),
    "cousins": (
        "Every summer at the same house.",
        ["games", "family memories"],
        "Guess which family function this photograph was taken at.",
    ),
    "club": (
        "Five people, one shared love of good light.",
        ["photography", "travel"],
        "Capture the same colour from five different perspectives.",
    ),
}
# Days ago, what happened, and how many people took part.
HISTORY = (
    (6, ["photo"], 2),
    (5, ["memory", "photo"], 3),
    (4, ["photo"], 1),
    (3, ["quest", "talk"], 3),
    (2, ["elder", "photo"], 2),
)
# What the family's journal remembers: kind, days ago, who told it (nobody, for most).
EVENTS = (("quest_told", 1, "arjun"), ("call", 3, None), ("played", 4, None), ("bloom", 6, None))


def seed(conn, demo) -> None:
    today = demo.now.astimezone(ZONE).date()
    samples = make.samples()
    bank = {q["title"]: q for q in samples["quests"] + samples["demo_quests"]}
    for key, group in demo.groups.items():
        if key not in GROUPS:
            continue
        about, likes, title = GROUPS[key]
        conn.execute(
            "INSERT OR IGNORE INTO group_about(group_id, about, interests_json) VALUES (?, ?, ?)",
            (group["id"], about, json.dumps(likes)),
        )
        quest = bank.get(title)
        if quest:
            conn.execute(
                "INSERT OR IGNORE INTO quest(id, group_id, local_date, title, body, why,"
                " steps_json, minutes, action, source, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'fake', ?)",
                (
                    new_id(),
                    group["id"],
                    today.isoformat(),
                    quest["title"],
                    quest["body"],
                    quest["why"],
                    json.dumps(quest["steps"], ensure_ascii=False),
                    quest["minutes"],
                    quest["action"],
                    clock.iso(demo.now),
                ),
            )
    family = demo.groups.get("family")
    if not family:
        return
    for ago, kinds, people in HISTORY:
        day = (today - timedelta(days=ago)).isoformat()
        together = "talk" in kinds
        conn.execute(
            "INSERT OR IGNORE INTO growth_day(group_id, local_date, kinds_json, together, score)"
            " VALUES (?, ?, ?, ?, ?)",
            (
                family["id"],
                day,
                json.dumps(sorted(kinds)),
                int(together),
                growth.score(people, len(family["members"]), len(kinds), together),
            ),
        )
        conn.executemany(
            "INSERT OR IGNORE INTO growth_share(group_id, local_date, user_id) VALUES (?, ?, ?)",
            [(family["id"], day, member) for member in family["members"][1 : people + 1]],
        )
    conn.execute(
        "INSERT OR IGNORE INTO growth_bloom(group_id, week, created_at) VALUES (?, ?, ?)",
        (family["id"], growth.week_of(today).isoformat(), clock.iso(demo.now)),
    )
    for kind, ago, who in EVENTS:
        at = demo.now - timedelta(days=ago, hours=1)
        conn.execute(
            "INSERT INTO event(group_id, kind, actor_id, n, local_date, created_at)"
            " VALUES (?, ?, ?, 1, ?, ?)",
            (
                family["id"],
                kind,
                demo.people.get(who),
                at.astimezone(ZONE).date().isoformat(),
                clock.iso(at),
            ),
        )

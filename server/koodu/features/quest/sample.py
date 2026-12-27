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
        "Four of us in Bengaluru, Mysuru and Pune. Ajji is the boss.",
        ["family memories", "food", "photography"],
        "Ask an elder about their first home",
    ),
    "college": (
        "Same hostel, same mess food, different cities now.",
        ["technology", "music", "food"],
        "Explain one tech idea in under a minute",
    ),
    "cousins": (
        "Every summer at the same house.",
        ["games", "family memories"],
        "Recreate one old childhood pose",
    ),
    "school": ("Since class 6.", ["fitness", "food"], "Take a short walk and share the view"),
}
# Days ago, what happened, and how many people took part.
HISTORY = (
    (6, ["photo"], 2),
    (5, ["memory", "photo"], 3),
    (4, ["photo"], 1),
    (3, ["quest", "talk"], 3),
    (2, ["elder", "photo"], 2),
)


def seed(conn, demo) -> None:
    today = demo.now.astimezone(ZONE).date()
    bank = {q["title"]: q for q in make.samples()["quests"]}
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

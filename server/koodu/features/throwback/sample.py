"""Two games for a new sandbox: one still open, one already told."""

from __future__ import annotations

import json
from datetime import timedelta

from koodu import clock, media
from koodu.ai import make
from koodu.features.demo.sample import ZONE, picture
from koodu.ids import new_id

GAMES = (
    {
        "group": "family",
        "by": "amma",
        "picture": "scooter",
        "answer": "The day we brought the scooter home",
        "story": "Your grandfather would not let anyone ride it until it had a garland and a "
        "lemon under each wheel. Then all four of us got on at once.",
        "state": "open",
        "age": 3,
    },
    {
        "group": "cousins",
        "by": "nisha",
        "picture": "rangoli",
        "answer": "The Pongal rangoli competition",
        "story": "We finished it at midnight. By morning a goat had walked straight across "
        "it, and we still won second prize.",
        "state": "done",
        "age": 6,
        "right": ("divya", "Pongal rangoli competition?"),
    },
)


def seed(conn, demo) -> None:
    clues = json.dumps(make.samples()["clues"])
    for spec in GAMES:
        group_id, owner = demo.groups[spec["group"]]["id"], demo.people[spec["by"]]
        at = demo.now - timedelta(hours=spec["age"])
        file = media.keep(picture(spec["picture"]), "webp")
        media.own(conn, file, owner, "image/webp")
        game_id = new_id()
        conn.execute(
            "INSERT INTO game(id, group_id, owner_id, file, answer, story, clues_json, state,"
            " lang, source, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'en', 'fake', ?)",
            (
                game_id,
                group_id,
                owner,
                file,
                spec["answer"],
                spec["story"],
                clues,
                spec["state"],
                clock.iso(at),
            ),
        )
        for kind in ("game", "game_done") if spec["state"] == "done" else ("game",):
            conn.execute(
                "INSERT INTO event(group_id, kind, actor_id, ref_id, n, local_date, created_at)"
                " VALUES (?, ?, ?, ?, 1, ?, ?)",
                (
                    group_id,
                    kind,
                    owner,
                    game_id,
                    at.astimezone(ZONE).date().isoformat(),
                    clock.iso(at),
                ),
            )
        if "right" in spec:
            who, text = spec["right"]
            conn.execute(
                "INSERT INTO game_guess(id, game_id, user_id, text, is_right, created_at)"
                " VALUES (?, ?, ?, ?, 1, ?)",
                (new_id(), game_id, demo.people[who], text, clock.iso(at + timedelta(hours=1))),
            )

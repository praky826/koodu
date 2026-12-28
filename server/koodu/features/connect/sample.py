"""What the sample people enjoy. All of them said yes to being matched, except the visitor,
whose own interests stay private until they say otherwise."""

from __future__ import annotations

import json

from koodu import clock

LIKES = {
    "guest": ("cricket", "festivals", "technology", "photography", "music"),
    "thatha": ("cricket", "history", "music"),
    "paati": ("food", "music", "stories", "festivals"),
    "arjun": ("cricket", "technology", "films"),
    "amma": ("food", "nature", "films", "festivals"),
    "rohit": ("technology", "cricket", "photography"),
    "aditya": ("cricket", "films", "games"),
    "nisha": ("music", "photography", "travel"),
    "sneha": ("films", "music", "technology"),
    "priya": ("festivals", "photography", "music"),
    "sanjay": ("cricket", "food"),
    "rohan": ("photography", "travel"),
    "tanya": ("photography", "nature"),
}
OWN = {"thatha": ["Old radio programmes"]}


def seed(conn, demo) -> None:
    for key, likes in LIKES.items():
        user = demo.guest if key == "guest" else demo.people.get(key)
        if user:
            conn.execute(
                "INSERT INTO interest_profile VALUES (?, ?, ?, ?, 1, ?)",
                (
                    user,
                    json.dumps(dict.fromkeys(likes, 1)),
                    json.dumps(OWN.get(key, [])),
                    int(key != "guest"),
                    clock.iso(demo.now),
                ),
            )

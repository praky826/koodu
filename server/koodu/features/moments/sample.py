"""Sample moments for a new sandbox. The pictures are computer made, and the people made up."""

from __future__ import annotations

from datetime import timedelta

from koodu import clock, media
from koodu.features.demo.sample import picture
from koodu.ids import new_id

# group, by, picture, hours ago, caption, already seen by the visitor, loves, laughs
MOMENTS = (
    ("family", "amma", "dosa", 3, "My dosa became a map", False, ["appa"], ["arjun", "appa"]),
    ("family", "appa", "hibiscus", 20, None, False, ["amma", "paati"], []),
    ("family", "arjun", "carrom", 52, "Thatha is still unbeaten", True, ["amma"], []),
    ("family", "amma", "train", 100, "Window seat, as always", True, ["ananya"], ["appa"]),
    ("family", "ananya", "festival", 150, "Our street, all lit up", True, ["amma", "paati"], []),
    ("cousins", "divya", "terrace", 8, "Same terrace, ten years later", False, ["anu"], []),
    (
        "cousins",
        "nithin",
        "rangoli",
        75,
        "Four hours and one argument",
        True,
        ["divya", "priya"],
        [],
    ),
    ("cousins", "anu", "kites", 110, "Mine is the green one", True, ["divya"], ["nithin"]),
    ("college", "sneha", "maggi", 28, None, False, [], ["rohit"]),
    ("college", "rohit", "beach", 120, "One day, no phones. Almost.", True, ["sneha"], ["nisha"]),
    ("club", "tanya", "sunset", 220, "Orange, from the bus stop", False, ["kabir"], []),
    ("club", "rohan", "diya", 268, "Orange, one lamp", True, ["aishwarya", "tanya"], []),
)
# picture, by, hours ago, words
REPLIES = (
    ("dosa", "arjun", 2, "That is clearly Sri Lanka at the bottom."),
    ("dosa", "paati", 1, "Next time, less water in the batter."),
    ("terrace", "sanjay", 6, "I can still feel that floor in my back."),
)


def seed(conn, demo) -> None:
    for group, by, name, hours, caption, seen, loves, laughs in MOMENTS:
        moment_id, owner = new_id(), demo.people[by]
        file = media.keep(picture(name), "webp")
        media.own(conn, file, owner, "image/webp")
        conn.execute(
            "INSERT INTO moment(id, owner_id, file, caption, lang, created_at)"
            " VALUES (?, ?, ?, ?, 'en', ?)",
            (moment_id, owner, file, caption, clock.iso(demo.now - timedelta(hours=hours))),
        )
        conn.execute(
            "INSERT INTO moment_group VALUES (?, ?)", (moment_id, demo.groups[group]["id"])
        )
        for picture_name, who, ago, text in REPLIES:
            if picture_name == name:
                conn.execute(
                    "INSERT INTO moment_reply VALUES (?, ?, ?, ?, ?, 'en', ?)",
                    (
                        new_id(),
                        moment_id,
                        demo.groups[group]["id"],
                        demo.people[who],
                        text,
                        clock.iso(demo.now - timedelta(hours=ago)),
                    ),
                )
        if seen:
            conn.execute("INSERT INTO moment_seen VALUES (?, ?)", (moment_id, demo.guest))
        for kind, people in (("love", loves), ("laugh", laughs)):
            conn.executemany(
                "INSERT INTO moment_react VALUES (?, ?, ?)",
                [(moment_id, demo.people[person], kind) for person in people],
            )

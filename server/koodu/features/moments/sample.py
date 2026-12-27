"""Sample moments for a new sandbox. The pictures are drawn, and the people are made up."""

from __future__ import annotations

from datetime import timedelta

from koodu import clock, media
from koodu.features.demo.sample import picture
from koodu.ids import new_id

# group, by, picture, hours ago, caption, already seen by the visitor, loves, laughs
MOMENTS = (
    ("family", "amma", "dosa", 3, "My dosa became a map", False, ["appa"], ["anna", "appa"]),
    ("family", "appa", "hibiscus", 20, None, False, ["amma"], []),
    ("family", "anna", "scooter", 52, "Appa's old scooter still starts", True, ["amma"], []),
    ("family", "amma", "train", 100, "Window seat, as always", True, ["anna"], ["appa", "anna"]),
    ("family", "appa", "festival", 150, "Our street, all lit up", True, ["amma", "anna"], []),
    ("cousins", "divya", "terrace", 8, "Same terrace, ten years later", False, ["nisha"], []),
    ("cousins", "karthik", "puppy", 75, None, True, ["divya", "nisha"], []),
    ("cousins", "nisha", "kites", 110, "Mine is the green one", True, ["divya"], ["karthik"]),
    ("college", "sneha", "maggi", 28, None, False, [], ["rahul"]),
    ("college", "rahul", "beach", 120, "One day, no phones. Almost.", True, ["sneha"], ["sneha"]),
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
        if seen:
            conn.execute("INSERT INTO moment_seen VALUES (?, ?)", (moment_id, demo.guest))
        for kind, people in (("love", loves), ("laugh", laughs)):
            conn.executemany(
                "INSERT INTO moment_react VALUES (?, ?, ?)",
                [(moment_id, demo.people[person], kind) for person in people],
            )

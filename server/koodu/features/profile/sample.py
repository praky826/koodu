"""Drawn portraits for the made-up people of a sandbox (tools/people/draw.js)."""

from __future__ import annotations

from koodu import media
from koodu.features.demo.sample import picture


def seed(conn, demo) -> None:
    for key, person in {**demo.people, "meera": demo.guest}.items():
        file = media.keep(picture(f"people/{key}"), "webp")
        media.own(conn, file, person, "image/webp")
        conn.execute(
            "INSERT OR REPLACE INTO avatar(user_id, file, version) VALUES (?, ?, 'sample')",
            (person, file),
        )

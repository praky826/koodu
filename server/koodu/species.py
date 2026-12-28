"""Which plant a courtyard grows. It decides how the plant looks and what it is called, and
nothing else: growth, stages, blooming weeks and privacy are the same for all of them.

The words on screen are in the web's `plants` strings, the pictures in web/public/plants.
"""

from __future__ import annotations

from koodu import clock
from koodu.db import Conn

SPECIES = {  # id: (name, botanical name)
    "tulsi": ("Tulsi", "Ocimum tenuiflorum"),
    "pothos": ("Golden Pothos", "Epipremnum aureum"),
    "spider": ("Spider Plant", "Chlorophytum comosum"),
    "prayer": ("Prayer Plant", "Maranta leuconeura"),
    "peperomia": ("Peperomia", "Peperomia obtusifolia"),
    "hibiscus": ("Hibiscus", "Hibiscus rosa-sinensis"),
}
DEFAULT = "tulsi"
ASSET_VERSION = 4

GROUP_TYPES = ("family", "cousins", "friends", "college", "club", "fitness", "hobby", "other")
RECOMMENDED = {
    "family": "tulsi",
    "cousins": "spider",
    "friends": "peperomia",
    "college": "pothos",
    "club": "prayer",
    "fitness": "hibiscus",
    "hobby": "prayer",
    "other": "hibiscus",
}


def of(conn: Conn, group_id: str) -> dict:
    """Never says who chose it. `chosen` is False while the group still has the first tulsi."""
    row = conn.execute(
        "SELECT species_id, asset_version FROM group_plant_profile WHERE group_id = ?", (group_id,)
    ).fetchone()
    known = row["species_id"] if row and row["species_id"] in SPECIES else DEFAULT
    return {
        "species": known,
        "species_name": SPECIES[known][0],
        "asset_version": ASSET_VERSION,
        "chosen": row is not None,
    }


def choose(conn: Conn, group_id: str, species_id: str, user_id: str | None, now) -> bool:
    """True when the plant is another one than before. No growth, pot or history is touched."""
    before = of(conn, group_id)["species"]
    conn.execute(
        "INSERT INTO group_plant_profile(group_id, species_id, selected_by, selected_at,"
        " asset_version) VALUES (?, ?, ?, ?, ?) ON CONFLICT(group_id) DO UPDATE SET"
        " species_id = excluded.species_id, selected_by = excluded.selected_by,"
        " selected_at = excluded.selected_at, asset_version = excluded.asset_version",
        (group_id, species_id, user_id, clock.iso(now), ASSET_VERSION),
    )
    return before != species_id

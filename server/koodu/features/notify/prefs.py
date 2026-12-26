"""One push_pref row a person: the switches, muted groups and the order of variants.

`queue` holds, for each kind, its variant ids in the order they will be used: the one
shown goes to the back, so it returns only after all others (rule 9). The order starts
at random for every subscriber. A shuffled list that has moved on by one is as random
as one that has not, so it does not show who was rung and who was the caller (R13).
"""

from __future__ import annotations

import json
import secrets
from functools import cache

from koodu import config
from koodu.db import Conn

SWITCHES = ("chai", "snap", "call", "elder", "wrapped", "stage", "question", "spark")

_random = secrets.SystemRandom()


@cache
def bank() -> dict[str, list[dict]]:
    """content/notifications.en.json: {kind: [variant]}."""
    path = config.ROOT / "content" / "notifications.en.json"
    found = json.loads(path.read_text(encoding="utf-8"))
    return {kind: variants for kind, variants in found.items() if not kind.startswith("_")}


def load(db: Conn, user_id: str) -> dict:
    row = db.execute("SELECT prefs_json FROM push_pref WHERE user_id = ?", (user_id,)).fetchone()
    stored = json.loads(row["prefs_json"]) if row else {}
    return dict.fromkeys(SWITCHES, True) | {"muted_groups": [], "queue": {}} | stored


def save(db: Conn, user_id: str, prefs: dict) -> None:
    db.execute(
        "INSERT INTO push_pref(user_id, prefs_json) VALUES (?, ?)"
        " ON CONFLICT(user_id) DO UPDATE SET prefs_json = excluded.prefs_json",
        (user_id, json.dumps(prefs)),
    )


def queue(prefs: dict, kind: str) -> list[str]:
    """This person's order for the kind, filled in at random where it is new."""
    ids = [variant["id"] for variant in bank()[kind]]
    order = [i for i in prefs["queue"].get(kind, []) if i in ids]
    new = [i for i in ids if i not in order]
    _random.shuffle(new)
    prefs["queue"][kind] = new + order
    return prefs["queue"][kind]


def start_queues(db: Conn, user_id: str) -> None:
    """Every kind at once, before anything is sent."""
    prefs = load(db, user_id)
    for kind in bank():
        queue(prefs, kind)
    save(db, user_id, prefs)

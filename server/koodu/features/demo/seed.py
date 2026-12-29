"""A new sandbox, written straight into the tables (CONTRACTS 3).

This is the past: people, groups, four weeks of plant history, each tulsi, last week's and
this week's photos, voice notes and the grandparent. Nothing here goes out to anyone, so it
makes no push and grows no plant today.
"""

from __future__ import annotations

import json
import pkgutil
import random
from dataclasses import dataclass
from datetime import datetime, timedelta
from functools import cache
from importlib import import_module
from importlib.util import find_spec

from koodu import auth, clock, config, db, features, species, tulsi
from koodu.db import Conn
from koodu.features.demo import sample
from koodu.features.plant.rule import plant_state
from koodu.ids import new_id

LASTS = timedelta(hours=48)
UNDO = timedelta(seconds=5)
# Shown on Settings, so the sandbox account can be deleted there. Its handle is random.
PIN = "000000"
LIFE = {"instant": timedelta(hours=24), "snap": timedelta(days=7)}


@dataclass
class Demo:
    """What a feature needs to add its samples to a new sandbox."""

    world: str
    guest: str  # the visitor's user id
    people: dict  # "amma" -> user id, for every sample person
    groups: dict  # "family", "college", "cousins", "club" -> {"id", "members", "keys"}
    now: datetime


def _event(conn: Conn, group_id: str, kind: str, at, actor=None, ref=None, n=1) -> None:
    conn.execute(
        "INSERT INTO event(group_id, kind, actor_id, ref_id, n, local_date, created_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            group_id,
            kind,
            actor,
            ref,
            n,
            at.astimezone(sample.ZONE).date().isoformat(),
            clock.iso(at),
        ),
    )


def _plant(conn: Conn, group_id: str, days: list, now) -> None:
    """Days of the past four weeks, with an event for every stage reached."""
    so_far: dict = {}
    for ago, drops in days:
        at = now - timedelta(days=ago)
        day = at.astimezone(sample.ZONE).date()
        before = plant_state(so_far)[0]
        so_far[day] = drops
        conn.execute(
            "INSERT INTO plant_day(group_id, local_date, drops) VALUES (?, ?, ?)",
            (group_id, day.isoformat(), drops),
        )
        if plant_state(so_far)[0] > before:
            _event(conn, group_id, "stage", at)


def _tulsi(conn: Conn, group_id: str, spec: dict, today) -> None:
    """As if a task was done on every date up to `quiet` days ago, and on none since."""
    pots = [
        dict(zip(("g", "stem", "leaf", "branch", "wood"), pot, strict=True)) for pot in spec["pots"]
    ]
    last = (today - timedelta(days=spec["quiet"])).isoformat()
    pot, missed = pots[-1], spec["quiet"] - 1
    pot["day"] = pot["best"] = spec.get("day") or tulsi.day_of(pot)
    pot["dates"] = {
        str(day): (today - timedelta(days=spec["quiet"] + pot["day"] - day)).isoformat()
        for day in range(1, pot["day"] + 1)
    }
    until = (today - timedelta(days=1)).isoformat()
    conn.execute(
        "INSERT INTO tulsi(group_id, pots_json, stage, water, last_date, started, day)"
        " VALUES (?, ?, ?, 100, ?, ?, ?)",
        (
            group_id,
            json.dumps({"seed": spec["seed"], "pots": pots, "missed": missed, "until": until}),
            tulsi.stage_of(pot["day"]),
            last,
            (today - timedelta(days=28)).isoformat(),
            last,
        ),
    )


@cache
def _bank() -> dict[str, list[dict]]:
    path = config.ROOT / "content" / "tasks.en.json"
    found = json.loads(path.read_text(encoding="utf-8"))
    return {kind: tasks for kind, tasks in found.items() if isinstance(tasks, list)}


def _quests(conn: Conn, group_id: str, spec: dict, today) -> None:
    """Today's first tasks are the sample quests. If the bank lacks one, the day is left
    to the normal choice."""
    bank = _bank()
    known = {task["id"] for tasks in bank.values() for task in tasks}
    quests = spec["quests"]
    if not known.issuperset(quests):
        return
    kind = bank.get(spec["type"]) or bank["friends"]
    others = [t["id"] for t in kind + bank["any"] if t["id"] not in quests]
    chosen = [*quests, *random.sample(others, 3 - len(quests))]
    conn.executemany(
        "INSERT INTO task_day(group_id, local_date, slot, task_id) VALUES (?, ?, ?, ?)",
        [(group_id, today.isoformat(), slot, task_id) for slot, task_id in enumerate(chosen)],
    )


def _voice_notes(conn: Conn, notes: list, authors: dict, guest: str, now) -> None:
    """Words only: there is no recording, so the app reads them aloud itself."""
    for note in notes:
        note_id = new_id()
        at = now - timedelta(hours=note["age"])
        conn.execute(
            "INSERT INTO voice_note(id, client_id, author_id, title, text, len_s, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (
                note_id,
                note_id,
                authors[note["by"]],
                note["title"],
                note["text"],
                note["len"],
                clock.iso(at),
            ),
        )
        conn.execute(
            "INSERT INTO voice_to(note_id, viewer_id, heard_at) VALUES (?, ?, ?)",
            (note_id, guest, clock.iso(at) if note.get("heard") else None),
        )


def _photo(conn: Conn, world: str, spec: dict, at, owner: str, groups: list) -> tuple[str, str]:
    """A photo already out. The job row says so, or it would be released a second time."""
    photo_id = new_id()
    release = at + UNDO
    relative = f"photos/{photo_id}.webp"
    conn.execute(
        "INSERT INTO photo(id, client_id, owner_id, kind, caption, caption_lang, file,"
        " release_at, expires_at, created_at) VALUES (?, ?, ?, ?, ?, 'en', ?, ?, ?, ?)",
        (
            photo_id,
            photo_id,
            owner,
            spec["kind"],
            spec["caption"],
            relative,
            clock.iso(release),
            clock.iso(release + LIFE[spec["kind"]]),
            clock.iso(at),
        ),
    )
    conn.executemany(
        "INSERT INTO photo_group(photo_id, group_id) VALUES (?, ?)",
        [(photo_id, group["id"]) for group in groups],
    )
    viewers = {m for group in groups for m in group["members"]} - {owner}
    conn.executemany(
        "INSERT INTO photo_view(photo_id, viewer_id) VALUES (?, ?)",
        [(photo_id, viewer) for viewer in viewers],
    )
    conn.execute(
        "INSERT INTO job(key, kind, world_id, run_at, state) VALUES (?, 'photo_release', ?, ?,"
        " 'done')",
        (f"photo:{photo_id}", world, clock.iso(release)),
    )
    return photo_id, relative


def create() -> tuple[str, str]:
    """(world id, the guest's user id)."""
    content = sample.data()
    now = clock.now()
    past = now - timedelta(days=35)
    last_saturday = sample.next_saturday(now) - timedelta(days=7)
    today = now.astimezone(sample.ZONE).date()
    world = new_id()
    files: list[tuple[str, str]] = []
    pin_hash = auth.hash_pin(PIN)  # slow on purpose, so outside the transaction
    with db.write() as conn:
        conn.execute(
            "INSERT INTO world(id, offset_s, expires_at) VALUES (?, 0, ?)",
            (world, clock.iso(now + LASTS)),
        )

        def person(handle: str, name: str, setup_done: int) -> str:
            user_id = new_id()
            conn.execute(
                "INSERT INTO app_user(id, world_id, handle, name, setup_done, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                (user_id, world, handle, name, setup_done, clock.iso(past)),
            )
            return user_id

        guest = person(f"guest.{world[:12]}", content["guest"], 1)
        conn.execute("UPDATE app_user SET pin_hash = ? WHERE id = ?", (pin_hash, guest))
        people = {
            key: person(f"~{key}.{world[:12]}", who["name"], 1)
            for key, who in content["people"].items()
        }
        conn.executemany(
            "INSERT INTO circle(owner_id, person_id, level) VALUES (?, ?, ?)",
            [(guest, people[key], who["circle"]) for key, who in content["people"].items()],
        )
        conn.executemany(  # so the visitor's family map is a tree from the start
            "INSERT INTO kin VALUES (?, ?, ?)",
            [
                (guest, people[key], who["kin"])
                for key, who in content["people"].items()
                if "kin" in who
            ],
        )

        groups: dict[str, dict] = {}
        for spec in content["groups"]:
            group_id = new_id()
            members = [guest, *(people[key] for key in spec["members"])]
            groups[spec["key"]] = {"id": group_id, "members": members, "keys": spec["members"]}
            conn.execute(
                "INSERT INTO grp(id, world_id, name, type, tz, creator_id, created_at)"
                " VALUES (?, ?, ?, ?, 'Asia/Kolkata', ?, ?)",
                (group_id, world, spec["name"], spec["type"], guest, clock.iso(past)),
            )
            conn.executemany(
                "INSERT INTO member(group_id, user_id, joined_at) VALUES (?, ?, ?)",
                [(group_id, member, clock.iso(past)) for member in members],
            )
            _plant(conn, group_id, spec["plant"], now)
            conn.execute(
                "INSERT INTO plant_seen(group_id, user_id, drops) VALUES (?, ?, ?)",
                (group_id, guest, sum(drops for _, drops in spec["plant"])),
            )
            _tulsi(conn, group_id, spec["tulsi"], today)
            species.choose(conn, group_id, spec["species"], guest, past)
            _quests(conn, group_id, spec, today)

        def when(spec: dict):
            if "week" in spec:
                return last_saturday - timedelta(hours=spec["week"])
            return now - timedelta(hours=spec["age"])

        def share(spec: dict) -> None:
            owner = people[spec["by"]]
            at = when(spec)
            mine = [g for g in groups.values() if owner in g["members"]]
            photo_id, relative = _photo(conn, world, spec, at, owner, mine)
            files.append((relative, spec["picture"]))
            for viewer in {*spec.get("laughs", []), *spec.get("hearts", [])}:
                conn.execute(
                    "INSERT INTO reaction(photo_id, user_id, laugh, heart) VALUES (?, ?, ?, ?)",
                    (
                        photo_id,
                        people[viewer],
                        int(viewer in spec.get("laughs", [])),
                        int(viewer in spec.get("hearts", [])),
                    ),
                )
            if "week" in spec:  # last week's was seen at the time
                conn.execute(
                    "UPDATE photo_view SET opened_at = ?, gone_at = ? WHERE photo_id = ?",
                    (clock.iso(at), clock.iso(at), photo_id),
                )
            elif spec.get("seen"):  # one instant waits in the pile, the rest were looked at
                conn.execute(
                    "UPDATE photo_view SET opened_at = ?, gone_at = ?"
                    " WHERE photo_id = ? AND viewer_id = ?",
                    (clock.iso(at), clock.iso(at), photo_id, guest),
                )
            for group in mine:
                _event(conn, group["id"], "photo", at, owner, photo_id)

        # Oldest first, so that events are numbered in the order things happened.
        for spec in sorted((p for p in content["photos"] if "week" in p), key=when):
            share(spec)
        family = groups["family"]["id"]
        heard = conn.execute("SELECT COALESCE(MAX(id), 0) FROM event").fetchone()[0]
        for spec in sorted((p for p in content["photos"] if "age" in p), key=when):
            share(spec)
        _event(conn, family, "task", now - timedelta(hours=1), n=3)

        _voice_notes(conn, content["voice_notes"], people, guest, now)

        # No number at all, so nothing can ever dial it.
        elder_id = new_id()
        conn.execute(
            "INSERT INTO elder(id, group_id, name, lang, added_by, consent, next_due,"
            " news_cursor, created_at) VALUES (?, ?, ?, ?, ?, 'yes', ?, ?, ?)",
            (
                elder_id,
                family,
                content["elder"]["name"],
                content["elder"]["lang"],
                people["amma"],
                (now.astimezone(sample.ZONE).date() + timedelta(days=1)).isoformat(),
                heard,
                clock.iso(past),
            ),
        )

        conn.execute(
            "INSERT INTO elder_time(elder_id, hour) VALUES (?, ?)",
            (elder_id, content["elder_time"]),
        )
        # What he said at his last call. The family's plant is as if it were long ago.
        note = content["elder_note"]
        local = now.astimezone(sample.ZONE)
        said = local.replace(hour=content["elder_time"], minute=0, second=0, microsecond=0)
        conn.execute(
            "INSERT INTO elder_note(id, group_id, elder_id, text, lang, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?)",
            (
                new_id(),
                family,
                elder_id,
                note["text"],
                note["lang"],
                clock.iso(said if said <= now else said - timedelta(days=1)),
            ),
        )
        conn.execute("UPDATE elder SET wants_call = ? WHERE id = ?", (max(heard, 1), elder_id))

        # Each feature adds its own samples: features/<name>/sample.py, seed(conn, demo).
        demo = Demo(world, guest, people, groups, now)
        for info in pkgutil.iter_modules(features.__path__):
            if info.name != "demo" and find_spec(f"koodu.features.{info.name}.sample"):
                import_module(f"koodu.features.{info.name}.sample").seed(conn, demo)

        folder = config.settings().data
        (folder / "photos").mkdir(parents=True, exist_ok=True)
        for relative, name in files:
            (folder / relative).write_bytes(sample.picture(name))
    return world, guest

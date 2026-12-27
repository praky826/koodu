"""A new sandbox, written straight into the tables (CONTRACTS 3).

This is the past: people, groups, four weeks of plant history, last week's and this
week's photos and the grandparent. Nothing here goes out to anyone, so it makes no push
and grows no plant today.
"""

from __future__ import annotations

import json
from datetime import timedelta

from koodu import auth, clock, config, db, plant
from koodu.db import Conn
from koodu.features.demo import sample
from koodu.features.plant import month, rule
from koodu.ids import new_id

LASTS = timedelta(hours=48)
UNDO = timedelta(seconds=5)
# Shown on Settings, so the sandbox account can be deleted there. Its handle is random.
PIN = "000000"
LIFE = {"instant": timedelta(hours=24), "snap": timedelta(days=7)}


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


def _tulsi(conn: Conn, group_id: str, days: list, now) -> dict:
    """The past weeks of a family. A day that is not listed had someone quiet in it."""
    listed = dict(days)
    first = max(listed)
    today = now.astimezone(sample.ZONE).date()
    state = rule.new_state()
    for ago in range(first, 0, -1):
        at, day = now - timedelta(days=ago), today - timedelta(days=ago)
        before = rule.stage(state)
        state = month.judge(state, day, lambda _: True, 0)
        for kind in listed.get(ago, "").split():
            state = month.apply(state, day, kind)
        step = rule.stage(state) - before
        if step:
            _event(conn, group_id, "stage" if step > 0 else "stage_down", at)
    state = month.judge(state, today, lambda _: True, 0)
    plant.save(conn, group_id, state)
    return state


def _plant(conn: Conn, group_id: str, days: list, now) -> dict:
    """The past weeks, played through the real rule, with an event for every stage
    reached. A kind named twice on a day came from two people."""
    state = rule.new_state()
    for ago, kinds in days:
        at = now - timedelta(days=ago)
        day = at.astimezone(sample.ZONE).date()
        before = rule.stage(state)
        for n, kind in enumerate(kinds.split()):
            state = rule.apply(state, day, kind, str(n))
        if rule.stage(state) > before:
            _event(conn, group_id, "stage", at)
    state["today"] = None  # those senders are made up, and that day is over
    plant.save(conn, group_id, state)
    return state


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

        guest = person(f"guest.{world[:12]}", content["guest"], 0)
        conn.execute("UPDATE app_user SET pin_hash = ? WHERE id = ?", (pin_hash, guest))
        people = {
            key: person(f"~{key}.{world[:12]}", who["name"], 1)
            for key, who in content["people"].items()
        }
        conn.executemany(
            "INSERT INTO circle(owner_id, person_id, level) VALUES (?, ?, ?)",
            [(guest, people[key], who["circle"]) for key, who in content["people"].items()],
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
            grow = _tulsi if spec["type"] == "family" else _plant
            state = grow(conn, group_id, spec["plant"], now)
            conn.execute(
                "INSERT INTO plant_seen(group_id, user_id, pots_json) VALUES (?, ?, ?)",
                (group_id, guest, json.dumps(state["pots"])),
            )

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

        # No number at all, so nothing can ever dial it.
        conn.execute(
            "INSERT INTO elder(id, group_id, name, lang, added_by, consent, next_due,"
            " news_cursor, created_at) VALUES (?, ?, 'Ajji', 'kn', ?, 'yes', ?, ?, ?)",
            (
                new_id(),
                family,
                people["amma"],
                (now.astimezone(sample.ZONE).date() + timedelta(days=1)).isoformat(),
                heard,
                clock.iso(past),
            ),
        )

        folder = config.settings().data
        (folder / "photos").mkdir(parents=True, exist_ok=True)
        for relative, name in files:
            (folder / relative).write_bytes(sample.picture(name))
    return world, guest

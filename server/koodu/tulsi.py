"""The plant every screen draws. Which plant it is comes from `species.py`: every species
grows by exactly this rule.

A pot is a seed on day 1 and fully grown on day 30. It grows when people keep in touch:

- two days on a date when people talked: a call, or word from the grandparent
- one day on a date when two different people shared, answered or did anything here
- nothing on any other date. It never goes back. After some quiet dates its leaves droop,
  until the next date that is kept.

A date counts once, however much happened on it. What it is worth is decided in `steps` alone.
"""

from __future__ import annotations

import copy
import hashlib
import json
from datetime import date, timedelta
from zoneinfo import ZoneInfo

from koodu import clock, events, growth, species, vitality

LEAN = {  # the part of the plant that each kind of contact grows
    "snap": "leaf",
    "instant": "leaf",
    "moment": "leaf",
    "memory": "wood",
    "quest": "stem",
    "task": "stem",
    "game": "branch",
    "call": "branch",
    "elder": "wood",
}
STAGE_DAYS = (1, 2, 7, 15, 30)  # the day on which each stage begins
GROWN = 30  # the last day with a picture of its own
RESTS = 10  # dates a full plant is kept before the next one starts a new pot
VOICES = {"talk", "elder"}  # the kinds of a date (growth.CATEGORY) on which people talked
TALKED = 2  # days it grows then
SHARED = 1  # and on a date when PEOPLE different people came by
PEOPLE = 2
# Pots from before the days were counted: their points and the days they stand for.
FROM_POINTS = ((0, 1), (1, 2), (90, 7), (250, 15), (500, GROWN))
SOAKED = 100
# Old drops and the points they stand for; evenly in between.
FROM_DROPS = ((0, 0), (1, 1), (6, 90), (15, 250), (30, 500), (60, 800))
SPLIT = {"stem": 0.22, "leaf": 0.24, "branch": 0.24, "wood": 0.08}


# --- the rule ------------------------------------------------------------------------


def _between(table, value: float) -> float:
    """What `value` stands for in a table of pairs, evenly in between."""
    for (low, a), (high, b) in zip(table, table[1:], strict=False):
        if value <= high:
            return a + (b - a) * (value - low) / (high - low)
    return table[-1][1]


def day_of(pot: dict) -> int:
    """1 (a seed) to 30 (fully grown)."""
    return pot["day"] if "day" in pot else int(_between(FROM_POINTS, pot["g"]))


def _count_days(pot: dict) -> None:
    """Gives a pot from before the days its day, and how long it has been full."""
    if "day" not in pot:
        pot["rest"] = int(_between(((500, 0), (800, RESTS)), max(500, pot["g"])))
        pot["day"] = day_of(pot)


def stage_of(day: int) -> int:
    return sum(1 for start in STAGE_DAYS if day >= start) - 1


def progress(day: int) -> float:
    """How far to the next stage, 0 to 1."""
    stage = stage_of(day)
    if stage == len(STAGE_DAYS) - 1:
        return 1.0
    start, end = STAGE_DAYS[stage : stage + 2]
    return round((day - start) / (end - start), 1)


def new_pot() -> dict:
    return {"day": 1, "g": 0, "stem": 0, "leaf": 0, "branch": 0, "wood": 0}


def _grow(st: dict, date_: date) -> None:
    pot = st["pots"][-1]
    if pot["day"] < GROWN:
        pot["day"] += 1
        pot["best"] = max(pot["best"], pot["day"])
        pot["dates"][str(pot["day"])] = date_.isoformat()
    elif pot.get("rest", 0) < RESTS:
        pot["rest"] = pot.get("rest", 0) + 1
    else:
        first = {"1": date_.isoformat()}
        st["pots"].append(new_pot() | {"best": 1, "dates": first})


def pass_date(st: dict, date_: date, days: int) -> None:
    """What one date does to the plant: `days` from `steps`. `dates` says on which date each
    day of it grew, `best` how far it ever came, `rest` how long a full plant has been kept."""
    pot = st["pots"][-1]
    _count_days(pot)
    pot["best"] = max(pot.get("best", 1), pot["day"])
    pot.setdefault("dates", {})
    st["missed"] = 0 if days else st["missed"] + 1
    for _ in range(days):
        _grow(st, date_)


def pot_from_drops(drops: int) -> dict:
    points = round(_between(FROM_DROPS, drops), 2)
    return {"g": points} | {part: round(points * share, 2) for part, share in SPLIT.items()}


# --- the tables ----------------------------------------------------------------------


def _seed(group_id: str) -> int:
    return int(hashlib.sha256(group_id.encode()).hexdigest()[:8], 16) % 1000 + 1


def _planted(db, group_id: str) -> str | None:
    group = db.execute("SELECT created_at, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
    if not group["created_at"]:
        return None
    return clock.parse(group["created_at"]).astimezone(ZoneInfo(group["tz"])).date().isoformat()


def steps(db, group_id: str, day: date) -> int:
    """How many days the plant grows for this date. The sample people of a demo count as one
    person who came by, so that a visitor alone can see it grow."""
    row = db.execute(
        "SELECT kinds_json FROM growth_day WHERE group_id = ? AND local_date = ?",
        (group_id, day.isoformat()),
    ).fetchone()
    if row and VOICES & set(json.loads(row["kinds_json"])):
        return TALKED
    members = db.execute(
        "SELECT u.world_id IS NOT NULL AND u.handle LIKE '~%' AS sample,"
        " EXISTS (SELECT 1 FROM growth_task t WHERE t.group_id = m.group_id"
        "  AND t.local_date = ? AND t.user_id = m.user_id) AS came"
        " FROM member m JOIN app_user u ON u.id = m.user_id"
        " WHERE m.group_id = ? AND m.left_at IS NULL AND m.removed = 0",
        (day.isoformat(), group_id),
    ).fetchall()
    came = sum(1 for m in members if m["came"] and not m["sample"])
    if came and any(m["sample"] for m in members):
        came += 1
    return SHARED if came and came >= min(PEOPLE, len(members)) else 0


def talked_today(db, group_id: str) -> bool:
    row = db.execute(
        "SELECT kinds_json FROM growth_day WHERE group_id = ? AND local_date = ?",
        (group_id, _today(db, group_id).isoformat()),
    ).fetchone()
    return bool(row) and "talk" in json.loads(row["kinds_json"])


def _load(db, group_id: str, today: date) -> dict:
    """The group's plant as it was when yesterday ended. A group with no row starts from its
    old drops. Changes nothing in the tables."""
    row = db.execute("SELECT * FROM tulsi WHERE group_id = ?", (group_id,)).fetchone()
    yesterday = today - timedelta(days=1)
    if row is None:
        # Days before today only: whatever happens today is counted by `add` itself.
        old = db.execute(
            "SELECT COALESCE(SUM(drops), 0) AS drops, MIN(local_date) AS first,"
            " MAX(local_date) AS last FROM plant_day"
            " WHERE group_id = ? AND drops > 0 AND local_date < ?",
            (group_id, today.isoformat()),
        ).fetchone()
        st = {"pots": [pot_from_drops(old["drops"])], "seed": None, "missed": 0}
        last, started, same_day, until = old["last"], old["first"], False, yesterday
    else:
        saved = json.loads(row["pots_json"])
        st = {
            "pots": saved["pots"],
            "seed": saved.get("seed"),
            "missed": saved.get("missed", 0),
        }
        last, started, same_day = row["last_date"], row["started"], row["day"] == today.isoformat()
        until = date.fromisoformat(saved["until"]) if "until" in saved else yesterday
    st["until"] = max(until, yesterday)
    while until < yesterday:
        until += timedelta(days=1)
        pass_date(st, until, steps(db, group_id, until))
    st["quiet"] = max((today - date.fromisoformat(last)).days, 0) if last else 0
    st["last"] = last
    st["started"] = started or today.isoformat()
    st["did"] = json.loads(row["did_json"]) if same_day else {}
    return st


def _with_today(db, group_id: str, st: dict, today: date) -> dict:
    """The plant to show. Today can only add to it: a date is quiet when it is over."""
    now = copy.deepcopy(st)
    now["steps"] = steps(db, group_id, today)
    if now["steps"]:
        pass_date(now, today, now["steps"])
    return now


def _save(db, group_id: str, st: dict, day: str) -> None:
    db.execute(
        "INSERT OR REPLACE INTO tulsi(group_id, pots_json, stage, water, last_date, started,"
        " day, did_json, first_photo_by, together) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0)",
        (
            group_id,
            json.dumps(
                {
                    "seed": st["seed"],
                    "pots": st["pots"],
                    "missed": st["missed"],
                    "until": st["until"].isoformat(),
                }
            ),
            stage_of(day_of(st["pots"][-1])),
            SOAKED,
            st["last"],
            st["started"],
            day,
            json.dumps(st["did"]),
        ),
    )


def _today(db, group_id: str) -> date:
    group = db.execute("SELECT world_id, tz FROM grp WHERE id = ?", (group_id,)).fetchone()
    return clock.local_date(group["world_id"], group["tz"])


def add(db, group_id: str, user_id: str | None, kind: str, *, together: bool = False) -> dict:
    """One real contact. user_id is None for a call and for the grandparent. `together`
    marks something two people did with each other. Joins the caller's transaction."""
    if kind not in LEAN:
        raise ValueError(f"unknown tulsi kind: {kind}")
    with db.tx():
        today = _today(db, group_id)
        st = _load(db, group_id, today)
        before = _with_today(db, group_id, st, today)
        if user_id:
            db.execute(
                "INSERT OR IGNORE INTO growth_task(group_id, local_date, user_id) VALUES (?, ?, ?)",
                (group_id, today.isoformat(), user_id),
            )
        points = growth.record(db, group_id, today, user_id, kind, together)
        points *= growth.RULE.points_per_score
        pot = st["pots"][-1]
        _count_days(pot)  # before its points change
        pot["g"] = round(pot["g"] + points, 2)
        pot[LEAN[kind]] = round(pot[LEAN[kind]] + points, 2)
        st["did"][kind] = 1
        st["last"] = today.isoformat()
        _save(db, group_id, st, today.isoformat())
        after = _with_today(db, group_id, st, today)
        old, new = before["pots"][-1], after["pots"][-1]
        best = max(old.get("best", 1), day_of(old))
        bloomed = growth.bloom(db, group_id, today)
        if bloomed:
            events.record(db, group_id, "bloom")
        return {
            "grew": after["steps"] > before["steps"],
            "new_stage": stage_of(day_of(new)) > stage_of(best),
            "new_pot": len(after["pots"]) > len(before["pots"]),
            "bloomed": bloomed,
        }


def best_stage(db, group_id: str) -> int:
    """The furthest any of the group's pots ever came. Nothing that opened closes again."""
    today = _today(db, group_id)
    pots = _with_today(db, group_id, _load(db, group_id, today), today)["pots"]
    return max(stage_of(max(p.get("best", 1), day_of(p))) for p in pots)


def state(db, group_id: str) -> dict:
    """What anyone in the group may see: nothing about who. Changes nothing."""
    today = _today(db, group_id)
    before = _load(db, group_id, today)
    st = _with_today(db, group_id, before, today)
    did, pot = st["did"], st["pots"][-1]
    day, dates = day_of(pot), dict(pot.get("dates", {}))
    if len(st["pots"]) == 1:  # the first seed was there from the start
        dates.setdefault("1", _planted(db, group_id))
    return {
        "water": SOAKED,  # the old meter: how fresh it looks is `vitality` now
        "quiet": st["quiet"],
        "day": day,
        # The date on which each day of it grew, from day 1; None where it is not known.
        "dates": [dates.get(str(n)) for n in range(1, day + 1)],
        "date": today.isoformat(),
        "kept": st["steps"] > 0,
        "missed": st["missed"],
        "stage": stage_of(day),
        "seed": st["seed"] if st["seed"] is not None else _seed(group_id),
        "pots": [{k: v for k, v in p.items() if k != "dates"} for p in st["pots"]],
        "today": {
            "light": bool({"snap", "moment"} & did.keys()),
            "dew": bool({"instant", "memory"} & did.keys()),
            "wet": bool({"task", "quest"} & did.keys()),
        },
        "blooming": growth.blooming(db, group_id, today),
        "progress": progress(day),
        **vitality.of(st["missed"], back=before["missed"] > 0),
        **species.of(db, group_id),
    }


def forget_day(db) -> None:
    """Nightly, for `db.world_id`: the dates that have passed are counted, and then who came
    by on them is dropped. Who took part at all is dropped once its week has passed."""
    with db.tx():
        groups = db.execute(
            "SELECT t.group_id, t.day FROM tulsi t JOIN grp g ON g.id = t.group_id"
            " WHERE g.world_id IS ?",
            (db.world_id,),
        ).fetchall()
        for row in groups:
            today = _today(db, row["group_id"])
            st = _load(db, row["group_id"], today)
            same_day = row["day"] == today.isoformat()
            _save(db, row["group_id"], st, row["day"] if same_day else None)
            db.execute(
                "DELETE FROM growth_task WHERE group_id = ? AND local_date < ?",
                (row["group_id"], today.isoformat()),
            )
    growth.forget(db)

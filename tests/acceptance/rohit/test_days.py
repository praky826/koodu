"""A plant is a seed on day 1 and fully grown on day 30. It grows two days on a date when
people talked, one when two of them came by, and never goes back."""

import json
from pathlib import Path

import pytest
from helpers import rows
from koodu import db, species, tulsi, vitality

PLANTS = Path(__file__).resolve().parents[3] / "web" / "public" / "plants"


def add(group, who, kind="quest"):
    with db.write() as conn:
        return tulsi.add(conn, group["id"], who and who.id, kind)


def seen(user, group):
    return next(p for p in user.client.get("/api/tulsi").json() if p["group_id"] == group["id"])


def test_a_month_of_small_things(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert (seen(amma, group)["day"], seen(amma, group)["stage"]) == (1, 0)
    days, stages, dates = [1], [0], []
    for _ in range(29):
        for kind in ("moment", "memory", "quest"):  # however many, a date is one day
            add(group, amma, kind)
            add(group, appa, kind)
        now = seen(amma, group)
        days.append(now["day"])
        stages.append(now["stage"])
        dates.append(now["date"])
        fake_clock.advance(days=1)
    assert days == list(range(1, 31))
    assert stages == [0] + [1] * 5 + [2] * 8 + [3] * 15 + [4]
    assert seen(amma, group)["dates"][1:] == dates and len(set(dates)) == 29


@pytest.mark.parametrize("kind", ["call", "elder"])
def test_talking_grows_it_two_days(make_user, make_group, fake_clock, kind):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert add(group, None, kind)["grew"] is True
    assert add(group, None, kind)["grew"] is False  # once a date
    now = seen(amma, group)
    assert (now["day"], now["kept"]) == (3, True)
    assert now["dates"][1:] == [now["date"]] * 2
    fake_clock.advance(days=1)
    assert seen(amma, group)["day"] == 3


def test_a_call_after_small_things_adds_the_second_day(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma, "moment")
    add(group, appa, "moment")
    assert seen(amma, group)["day"] == 2
    assert add(group, None, "call")["grew"] is True
    assert seen(amma, group)["day"] == 3


def test_it_takes_two_and_not_everyone(make_user, make_group):
    amma, appa, ravi = (make_user(n) for n in ("Amma", "Appa", "Ravi"))
    group = make_group(amma, members=[appa, ravi])
    for _ in range(3):
        assert add(group, amma, "moment")["grew"] is False
    now = seen(amma, group)
    assert (now["day"], now["kept"], now["mine"]["task"]) == (1, False, False)
    assert add(group, appa, "memory")["grew"] is True
    assert add(group, ravi, "quest")["grew"] is False
    now = seen(amma, group)
    assert (now["day"], now["kept"], now["mine"]["task"]) == (2, True, False)


def test_someone_alone_can_grow_it(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    add(group, amma, "moment")
    assert seen(amma, group)["day"] == 2


def test_quiet_dates_never_take_a_day_back(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    for _ in range(9):
        add(group, amma)
        fake_clock.advance(days=1)
    looks = []
    for _ in range(12):  # today is only over tomorrow
        now = seen(amma, group)
        looks.append((now["day"], now["vitality"]))
        assert len(now["dates"]) == now["day"]
        fake_clock.advance(days=1)
    assert looks == [(10, "active")] * 2 + [(10, "quiet")] * 3 + [(10, "long")] * 7
    told = add(group, amma)
    now = seen(amma, group)
    assert (now["day"], now["vitality"], now["recovering"]) == (11, "active", True)
    assert told["grew"] and not told["new_stage"]


def test_nothing_says_who_was_quiet(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma)
    fake_clock.advance(days=1)
    now = seen(appa, group)
    assert (now["day"], now["kept"]) == (1, False)
    assert amma.id not in str(now) and appa.id not in str(now)


def test_the_night_counts_the_date_and_forgets_who(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    add(group, amma)
    fake_clock.advance(days=1)
    before = seen(amma, group)
    with db.write() as conn:
        tulsi.forget_day(conn)
    assert rows("SELECT * FROM growth_task") == []
    assert seen(amma, group) == before and before["day"] == 2
    fake_clock.advance(days=1)
    assert seen(amma, group)["day"] == 2


def test_a_full_plant_stays_a_while_then_a_new_seed(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    told = []
    for _ in range(tulsi.GROWN - 1 + tulsi.RESTS + 1):
        told.append(add(group, amma)["new_pot"])
        fake_clock.advance(days=1)
    assert told == [False] * (tulsi.GROWN - 1 + tulsi.RESTS) + [True]
    now = seen(amma, group)
    assert (now["day"], now["stage"], len(now["pots"])) == (1, 0, 2)


def test_how_dry_it_looks():
    looks = ["active", "active", "quiet", "quiet", "quiet", "long", "long"]
    assert [vitality.level(n) for n in range(7)] == looks


@pytest.mark.parametrize(
    ("points", "stage"), [(0, 0), (1, 1), (89, 1), (90, 2), (250, 3), (500, 4)]
)
def test_plants_from_before_the_days_keep_their_stage(make_user, make_group, points, stage):
    amma = make_user("Amma")
    group = make_group(amma)
    with db.write() as conn:
        pot = {"g": points, "stem": 0, "leaf": 0, "branch": 0, "wood": 0}
        conn.execute(
            "INSERT INTO tulsi(group_id, pots_json, stage, water, last_date, started)"
            " VALUES (?, ?, 0, 100, '2026-01-01', '2026-01-01')",
            (group["id"], json.dumps({"seed": 5, "pots": [pot]})),
        )
    before = seen(amma, group)
    assert before["stage"] == stage
    add(group, amma)
    more = 1 if stage < 4 else 0
    assert seen(amma, group)["day"] == before["day"] + more
    assert len(rows("SELECT * FROM tulsi")) == 1


@pytest.mark.parametrize("kind", list(species.SPECIES))
def test_every_day_has_its_own_picture(kind):
    for folder in ("", "mini/"):
        days = [(PLANTS / kind / f"{folder}day-{n:02}.webp").read_bytes() for n in range(1, 31)]
        assert len(set(days)) == 30
        for n in range(7, 30):
            assert (PLANTS / kind / f"{folder}bloom-day-{n:02}.webp").exists()
        for look in ("quiet", "long"):  # dry, and very dry
            dry = [
                (PLANTS / kind / f"{folder}{look}-day-{n:02}.webp").read_bytes()
                for n in range(2, 31)
            ]
            assert len(set(dry) | set(days)) == 59


@pytest.mark.parametrize("kind", list(species.SPECIES))
def test_every_picture_has_its_leaves_apart_from_the_pot(kind):
    """Only the leaves answer to touch. Without the two layers the whole picture stays still."""
    shots = [f"day-{n:02}" for n in range(2, 31)] + [f"bloom-day-{n:02}" for n in range(7, 30)]
    shots += [f"milestone/frame-0{n}" for n in (1, 2, 3)]
    missing = [
        f"{layer}/{shot}"
        for shot in shots
        for layer in ("plant", "pot")
        if not (PLANTS / kind / layer / f"{shot}.webp").exists()
    ]
    missing += [  # a dry plant stands in the pot of the same day
        f"plant/{look}-day-{n:02}"
        for look in ("quiet", "long")
        for n in range(2, 31)
        if not (PLANTS / kind / "plant" / f"{look}-day-{n:02}.webp").exists()
    ]
    assert missing == []

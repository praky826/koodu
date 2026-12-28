"""A plant is a seed on day 1 and fully grown on day 30. It grows a day on each date when
everyone in the group did a task, and goes back a day, and dries, on a date without."""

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


def test_thirty_dates_from_seed_to_full(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert (seen(amma, group)["day"], seen(amma, group)["stage"]) == (1, 0)
    days, stages, dates = [1], [0], []
    for _ in range(29):
        for kind in ("quest", "task", "task"):  # however many, a date is one day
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


def test_it_waits_for_everyone(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert add(group, amma)["grew"] is False
    now = seen(amma, group)
    assert (now["day"], now["kept"], now["mine"]["task"]) == (1, False, False)
    assert add(group, appa)["grew"] is True
    assert add(group, appa, "task")["grew"] is False
    now = seen(amma, group)
    assert (now["day"], now["kept"]) == (2, True)


def test_only_tasks_make_it_older(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    for kind in ("moment", "memory", "game", "snap", "instant"):
        add(group, amma, kind)
    add(group, None, "call")
    assert seen(amma, group)["day"] == 1
    add(group, amma, "task")
    assert seen(amma, group)["day"] == 2


def test_each_date_without_takes_a_day_and_dries_it(make_user, make_group, fake_clock):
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
    dry = [(day, "long") for day in range(8, 0, -1)]
    assert looks == [(10, "active"), (9, "quiet"), *dry, (1, "long"), (1, "long")]
    with db.read() as conn:  # what opened with the plant stays open
        assert tulsi.best_stage(conn, group["id"]) == 2
    told = add(group, amma)
    now = seen(amma, group)
    assert (now["day"], now["vitality"], now["recovering"]) == (2, "active", True)
    assert told["grew"] and not told["new_stage"]  # it had been further before


def test_one_quiet_member_is_enough_to_lose_the_date(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    for _ in range(3):
        add(group, amma)
        add(group, appa)
        fake_clock.advance(days=1)
    add(group, amma)
    fake_clock.advance(days=1)
    now = seen(appa, group)
    assert (now["day"], now["vitality"]) == (3, "quiet")
    assert amma.id not in str(now) and appa.id not in str(now)


def test_someone_new_is_not_waited_for_on_the_first_date(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma)
    add(group, amma)
    fake_clock.advance(days=1)
    link = amma.client.post(f"/api/groups/{group['id']}/invites").json()["url"]
    appa.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept")
    add(group, amma)
    assert seen(amma, group)["day"] == 3
    fake_clock.advance(days=1)
    add(group, amma)
    assert seen(amma, group)["day"] == 3
    add(group, appa)
    assert seen(amma, group)["day"] == 4


def test_the_rule_can_be_one_task_from_anyone(make_user, make_group, monkeypatch):
    monkeypatch.setattr(tulsi, "EVERYONE", False)
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma)
    add(group, appa)
    assert seen(amma, group)["day"] == 2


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
    assert seen(amma, group)["day"] == 1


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
    assert [vitality.level(n) for n in range(4)] == ["active", "quiet", "long", "long"]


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

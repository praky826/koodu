"""The plant (R11). Photos and calls arrive here only as plant.add (CONTRACTS 4)."""

from datetime import date, timedelta

import pytest
from helpers import listening, local, pushes, rows, run
from koodu import db, plant


def state(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/plant")
    assert response.status_code == 200, f"GET /groups/g/plant -> {response.status_code}"
    return response.json()


def add(group, user, source="photo"):
    with db.write() as conn:
        plant.add(conn, group["id"], user and user.id, source)


def grown(group, drops):
    """Past days that add up to this many drops."""
    for n in range(drops):
        run(
            "INSERT INTO plant_day(group_id, local_date, drops) VALUES (?, ?, 1)",
            group["id"],
            (date(2026, 1, 1) + timedelta(days=n)).isoformat(),
        )


def rule():
    try:
        from koodu.features.plant import rule
    except ModuleNotFoundError:
        pytest.fail("server/koodu/features/plant/rule.py is not built")
    return rule


@pytest.mark.covers("R11")
@pytest.mark.parametrize(
    ("drops", "expected"),
    [
        (0, (0, 0, 1)),
        (1, (1, 1, 6)),
        (5, (1, 5, 6)),
        (6, (2, 6, 15)),
        (14, (2, 14, 15)),
        (15, (3, 15, 30)),
        (29, (3, 29, 30)),
        (30, (4, 30, None)),
        (90, (4, 90, None)),
    ],
)
def test_stages_start_at_1_6_15_and_30(drops, expected):
    days = {date(2026, 1, 1) + timedelta(days=n): 1 for n in range(drops)}
    assert tuple(rule().plant_state(days)) == expected


@pytest.mark.covers("R11")
def test_the_example_in_the_contract():
    days = {date(2026, 12, 25): 2, date(2026, 12, 26): 1}
    assert tuple(rule().plant_state(days)) == (1, 3, 6)


@pytest.mark.covers("R11")
@pytest.mark.parametrize(
    ("sharers", "call", "drops"),
    [(0, False, 0), (1, False, 1), (2, False, 2), (9, False, 2), (0, True, 2), (1, True, 2)],
)
def test_a_day_gives_0_1_or_2_drops(sharers, call, drops):
    assert rule().day_drops(sharers, call) == drops


@pytest.mark.covers("R11")
def test_a_day_through_the_real_plant(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert state(amma, group) == {"stage": 0, "drops": 0, "next_at": 1, "grew": False}
    add(group, amma)
    add(group, amma)
    add(group, amma, "task")
    assert state(amma, group)["drops"] == 1  # one person, however much
    add(group, appa, "task")
    assert state(amma, group)["drops"] == 2
    add(group, None, "call")
    assert state(amma, group)["drops"] == 2  # two is the most a day gives
    fake_clock.advance(days=1)
    add(group, None, "call")
    assert state(amma, group) | {"grew": None} == {
        "stage": 1,
        "drops": 4,
        "next_at": 6,
        "grew": None,
    }


@pytest.mark.covers("R11")
def test_grew_is_since_this_viewer_last_looked(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert state(amma, group)["grew"] is False and state(appa, group)["grew"] is False
    add(group, amma)
    assert state(amma, group)["grew"] is True
    assert state(amma, group)["grew"] is False
    assert state(appa, group)["grew"] is True


@pytest.mark.covers("R11")
def test_it_never_shrinks_when_an_account_is_deleted(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma)
    add(group, appa)
    assert state(amma, group)["drops"] == 2
    run("DELETE FROM app_user WHERE id = ?", appa.id)
    assert state(amma, group)["drops"] == 2
    add(group, amma, "task")  # the day is worked out again with one person left
    assert state(amma, group)["drops"] == 2


@pytest.mark.covers("R11")
def test_a_day_is_the_groups_own_day(make_user, make_group, fake_clock):
    amma, neil = make_user("Amma"), make_user("Neil", tz="America/New_York")
    india, york = make_group(amma, "India"), make_group(neil, "York")
    fake_clock.set(local("2026-12-23 23:50"))
    add(india, amma)
    add(york, neil)
    fake_clock.advance(minutes=20)  # past midnight in India, afternoon in New York
    add(india, amma)
    add(york, neil)
    assert state(amma, india)["drops"] == 2 and state(neil, york)["drops"] == 1


@pytest.mark.covers("R11", "R30")
def test_a_sandbox_plant_uses_sandbox_days(make_user, make_group, make_world):
    world = make_world(offset_s=2 * 86400)
    amma = make_user("Amma", world=world)
    group = make_group(amma)
    add(group, amma)
    assert rows("SELECT local_date FROM plant_day") == [{"local_date": "2026-12-25"}]


@pytest.mark.covers("R11")
def test_reaching_a_stage_is_an_event_and_a_push(make_user, make_group):
    amma, appa, other = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, members=[appa])
    make_group(other, "Elsewhere")
    grown(group, 4)
    add(group, amma)  # 5 drops
    assert rows("SELECT * FROM event WHERE kind = 'stage'") == [] and pushes("stage") == []
    add(group, appa)  # 6: Young plant
    assert state(amma, group)["stage"] == 2
    (event,) = rows("SELECT * FROM event WHERE kind = 'stage'")
    assert event["group_id"] == group["id"] and event["actor_id"] is None
    queued = pushes("stage")
    assert appa.id in {p["user_id"] for p in queued} <= {amma.id, appa.id}
    assert {p["group_id"] for p in queued} == {group["id"]}
    add(group, None, "call")
    assert len(rows("SELECT * FROM event WHERE kind = 'stage'")) == 1  # said once
    assert len(pushes("stage")) == len(queued)
    listed = amma.client.get("/api/groups").json()
    assert listed[0]["stage"] == 2


@pytest.mark.covers("R6", "R11")
def test_growth_from_a_photo_gives_no_hint(make_user, make_group):
    """plant.add cannot tell an instant from a snap, and the only hint for an instant is
    `pile` (CONTRACTS 4). A task or a call may say `plant`."""
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    assert state(appa, group)["drops"] == 0
    with listening(appa) as heard:
        add(group, amma, "photo")
        assert heard.types() == set()
    assert state(appa, group)["drops"] == 1


@pytest.mark.covers("R11")
def test_no_names_and_no_counts_per_person(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    stranger = make_user("Stranger")
    group = make_group(amma, members=[appa])
    add(group, amma)
    assert set(state(appa, group)) == {"stage", "drops", "next_at", "grew"}
    assert stranger.client.get(f"/api/groups/{group['id']}/plant").status_code == 404


@pytest.mark.covers("R11")
def test_who_shared_is_forgotten_after_the_day(make_user, make_group, fake_clock, tick):
    amma = make_user("Amma")
    group = make_group(amma)
    add(group, amma)
    done = amma.client.post(f"/api/groups/{group['id']}/tasks/0/done")
    assert done.status_code == 200
    assert rows("SELECT * FROM plant_share") and rows("SELECT * FROM task_done")
    fake_clock.set(local("2026-12-24 03:01"))
    tick()
    assert rows("SELECT * FROM plant_share") == [] and rows("SELECT * FROM task_done") == []
    assert state(amma, group)["drops"] == 1

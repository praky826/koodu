"""Three tasks a day (R12)."""

import json
import sqlite3

import pytest
from helpers import local, pushes, rows
from koodu import config, migrate


def bank():
    path = config.ROOT / "content" / "tasks.en.json"
    return json.loads(path.read_text(encoding="utf-8"))


def tasks(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/tasks")
    assert response.status_code == 200, f"GET /groups/g/tasks -> {response.status_code}"
    return response.json()


def finish(user, group, slot=0):
    return user.client.post(f"/api/groups/{group['id']}/tasks/{slot}/done")


@pytest.mark.covers("R12")
@pytest.mark.parametrize("type", ["family", "friends"])
def test_three_a_day_the_same_for_all_and_suited_to_the_group(make_user, make_group, type):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "G", type, members=[appa])
    today = tasks(amma, group)
    assert [t["slot"] for t in today] == [0, 1, 2]
    assert all(set(t) == {"slot", "task_id", "icon", "done"} for t in today)
    assert tasks(appa, group) == today == tasks(amma, group)
    icons = {t["id"]: t["icon"] for t in bank()[type] + bank()["any"]}
    assert all(icons[t["task_id"]] == t["icon"] and t["done"] is False for t in today)
    assert len({t["task_id"] for t in today}) == 3


@pytest.mark.covers("R12")
def test_nothing_repeats_within_seven_days(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    days = []
    for _ in range(16):
        days.append({t["task_id"] for t in tasks(amma, group)})
        fake_clock.advance(days=1)
    for first in range(len(days) - 6):
        week = days[first : first + 7]
        assert len(set().union(*week)) == 21, f"a repeat in the week from day {first}"


@pytest.mark.covers("R12")
def test_a_new_day_starts_at_the_groups_midnight(make_user, make_group, fake_clock):
    neil = make_user("Neil", tz="America/New_York")
    group = make_group(neil)
    fake_clock.set(local("2026-12-23 23:50", "America/New_York"))
    today = tasks(neil, group)
    fake_clock.advance(minutes=20)
    assert {t["task_id"] for t in tasks(neil, group)}.isdisjoint(t["task_id"] for t in today)


@pytest.mark.covers("R12", "R11")
def test_done_is_repeatable_and_counts_once(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    first = finish(amma, group, 1)
    assert first.status_code == 200, f"POST /tasks/1/done -> {first.status_code}"
    assert set(first.json()) == {"seed", "stage", "pots", "today", "seen", "trouble"}
    assert first.json()["pots"][0]["g"] == 27 and first.json()["stage"] == 1
    assert finish(amma, group, 1).json()["pots"] == first.json()["pots"]
    assert [t["done"] for t in tasks(amma, group)] == [False, True, False]
    (event,) = rows("SELECT * FROM event WHERE kind = 'task'")
    assert event["actor_id"] is None


@pytest.mark.covers("R12")
def test_only_i_see_what_i_did(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    before = tasks(appa, group)
    members = appa.client.get(f"/api/groups/{group['id']}").json()["members"]
    assert finish(amma, group).status_code == 200
    assert tasks(appa, group) == before
    group_now = appa.client.get(f"/api/groups/{group['id']}")
    assert group_now.json()["members"] == members
    plant = appa.client.get(f"/api/groups/{group['id']}/plant")
    assert "Amma" not in plant.text and amma.id not in plant.text
    assert all("Amma" not in p["vars_json"] for p in pushes("stage"))


@pytest.mark.covers("R12")
def test_wrong_slots_and_strangers(make_user, make_group):
    amma, stranger = make_user("Amma"), make_user("Stranger")
    group = make_group(amma)
    assert finish(amma, group).status_code == 200
    assert finish(amma, group, 3).status_code in (400, 404)
    assert stranger.client.get(f"/api/groups/{group['id']}/tasks").status_code == 404
    assert finish(stranger, group).status_code == 404


@pytest.mark.covers("R4", "R12")
def test_an_older_cousins_group_becomes_a_friends_group():
    old = sqlite3.connect(":memory:", isolation_level=None)
    old.executescript(
        "CREATE TABLE grp(id TEXT PRIMARY KEY, type TEXT);"
        "CREATE TABLE task_day(group_id TEXT, slot INT, task_id TEXT);"
        "INSERT INTO grp VALUES ('c', 'cousins'), ('f', 'family');"
        "INSERT INTO task_day VALUES ('c', 0, 'c12'), ('c', 1, 'a3'), ('f', 0, 'f1');"
    )
    migrate.run(old)
    migrate.run(old)  # a second start changes nothing
    assert dict(old.execute("SELECT id, type FROM grp")) == {"c": "friends", "f": "family"}
    chosen = [r[0] for r in old.execute("SELECT task_id FROM task_day ORDER BY group_id, slot")]
    assert chosen == ["r12", "a3", "f1"]

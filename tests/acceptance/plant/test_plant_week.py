"""The plant's week (R11): which of the last 7 days got a drop, and nothing else."""

from datetime import date, timedelta

import pytest
from helpers import local, rows, run
from koodu import db, plant

TODAY = date(2026, 12, 23)  # the fake clock starts at noon on this day in India


def week(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/plant/week")
    assert response.status_code == 200, f"GET /groups/g/plant/week -> {response.status_code}"
    return response.json()


def state(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/plant")
    assert response.status_code == 200, f"GET /groups/g/plant -> {response.status_code}"
    return response.json()


def add(group, user):
    with db.write() as conn:
        plant.add(conn, group["id"], user.id, "photo")


def day(group, ago, drops=1):
    run(
        "INSERT INTO plant_day(group_id, local_date, drops) VALUES (?, ?, ?)",
        group["id"],
        (TODAY - timedelta(days=ago)).isoformat(),
        drops,
    )


def marked(days):
    return [d["date"] for d in days if d["drop"]]


@pytest.mark.covers("R11")
def test_seven_days_oldest_first_with_today_last(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    days = week(amma, group)
    assert [d["date"] for d in days] == [f"2026-12-{n}" for n in range(17, 24)]
    assert all(d["drop"] is False for d in days)


@pytest.mark.covers("R11")
def test_only_days_with_a_drop_are_marked(make_user, make_group):
    amma = make_user("Amma")
    group, other = make_group(amma), make_group(amma, "Other")
    day(group, 0, drops=2)
    day(group, 2)
    day(group, 3, drops=0)
    day(group, 6)
    day(group, 7)  # one day too old
    day(other, 1)  # another group's
    days = week(amma, group)
    assert len(days) == 7
    assert marked(days) == ["2026-12-17", "2026-12-21", "2026-12-23"]


@pytest.mark.covers("R11")
def test_the_week_says_yes_or_no_and_nothing_else(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    add(group, amma)
    add(group, appa)
    response = appa.client.get(f"/api/groups/{group['id']}/plant/week")
    assert response.status_code == 200
    days = response.json()
    assert all(set(d) == {"date", "drop"} and isinstance(d["drop"], bool) for d in days)
    assert days[-1] == {"date": "2026-12-23", "drop": True}
    for private in (amma.id, appa.id, amma.handle, appa.handle, "Amma", "Appa"):
        assert private not in response.text


@pytest.mark.covers("R11")
def test_a_stranger_gets_404_for_the_week(make_user, make_group):
    amma, stranger = make_user("Amma"), make_user("Stranger")
    group = make_group(amma)
    assert stranger.client.get(f"/api/groups/{group['id']}/plant/week").status_code == 404


@pytest.mark.covers("R11")
def test_reading_the_week_is_not_looking_at_the_plant(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    assert state(amma, group)["grew"] is False
    add(group, amma)
    seen = rows("SELECT * FROM plant_seen")
    week(amma, group)
    assert rows("SELECT * FROM plant_seen") == seen
    assert state(amma, group)["grew"] is True


@pytest.mark.covers("R11")
def test_the_week_follows_the_groups_timezone(make_user, make_group, fake_clock):
    amma, neil = make_user("Amma"), make_user("Neil", tz="America/New_York")
    india, york = make_group(amma, "India"), make_group(neil, "York")
    fake_clock.set(local("2026-12-23 23:50"))
    add(india, amma)
    add(york, neil)
    assert week(amma, india)[-1] == {"date": "2026-12-23", "drop": True}
    fake_clock.advance(minutes=20)  # past midnight in India, afternoon in New York
    assert week(amma, india)[-2:] == [
        {"date": "2026-12-23", "drop": True},
        {"date": "2026-12-24", "drop": False},
    ]
    assert week(neil, york)[-1] == {"date": "2026-12-23", "drop": True}


@pytest.mark.covers("R11", "R30")
def test_a_sandbox_week_ends_on_the_sandbox_day(make_user, make_group, make_world):
    world = make_world(offset_s=2 * 86400)
    amma = make_user("Amma", world=world)
    group = make_group(amma)
    add(group, amma)
    assert week(amma, group)[-1] == {"date": "2026-12-25", "drop": True}

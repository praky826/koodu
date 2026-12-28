"""Calling is what grows the plant: in a group, one to one, or on an ordinary phone."""

import json

import pytest
from helpers import add_elder, everything, rows, run
from koodu import db, tulsi


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        group = make_group(amma, members=[appa, ravi])

    return Family


def seen(user, group):
    return next(p for p in user.client.get("/api/tulsi").json() if p["group_id"] == group["id"])


def talk_to(fake_clock, tick, one, other, seconds):
    """`one` rings `other`, who picks up; both apps beat every ten seconds."""
    to, back = f"/api/people/{other.id}", f"/api/people/{one.id}"
    assert one.client.post(f"{to}/call").status_code == 200
    assert other.client.post(f"{back}/call").status_code == 200
    for _ in range(seconds // 10):
        fake_clock.advance(10)
        one.client.post(f"{to}/beat")
        other.client.post(f"{back}/beat")
        tick()
    one.client.post(f"{to}/leave")


def test_a_call_to_one_person_grows_every_plant_they_share(family, make_group, fake_clock, tick):
    both = make_group(family.amma, "Cousins", "cousins", members=[family.appa])
    without = make_group(family.amma, "Work", "friends", members=[family.ravi])
    talk_to(fake_clock, tick, family.amma, family.appa, 40)
    assert [seen(family.amma, g)["day"] for g in (family.group, both, without)] == [3, 3, 1]


def test_twenty_seconds_or_nobody_there_is_not_a_call(family, fake_clock, tick):
    talk_to(fake_clock, tick, family.amma, family.appa, 20)
    assert seen(family.amma, family.group)["day"] == 1
    to = f"/api/people/{family.ravi.id}"
    family.amma.client.post(f"{to}/call")
    for _ in range(6):
        fake_clock.advance(10)
        family.amma.client.post(f"{to}/beat")
        tick()
    assert seen(family.amma, family.group)["day"] == 1


def test_nothing_is_left_of_who_called_whom(family, fake_clock, tick):
    def snapshot():
        found = everything().items()
        return {(t, json.dumps(r, sort_keys=True)) for t, all in found for r in all}

    before = snapshot()
    talk_to(fake_clock, tick, family.amma, family.appa, 40)
    left = [row for table, row in snapshot() - before if table not in ("job", "rate")]
    assert left and not [row for row in left if family.amma.id in row or family.appa.id in row]
    assert rows("SELECT * FROM event WHERE kind = 'call'") == []  # the journal is not told
    journal = family.ravi.client.get(f"/api/groups/{family.group['id']}/journal").text
    assert "call" not in journal.lower()


def test_ringing_the_grandparent_meets_the_request(family, make_user):
    group = family.group
    path = f"/api/groups/{group['id']}/elder"
    assert add_elder(family.amma, group).status_code == 200
    run("UPDATE elder SET wants_call = 1")
    run("INSERT INTO elder_call_time SELECT id, 'after seven', 'en' FROM elder")
    assert family.appa.client.get(path).json()["wants_call"] is True
    assert make_user("Stranger").client.post(f"{path}/called").status_code == 404
    assert family.ravi.client.post(f"{path}/called").status_code == 204
    card = family.appa.client.get(path).json()
    assert card["wants_call"] is False and "call_time" not in card
    assert seen(family.appa, group)["day"] == 3
    for table in ("event", "growth_task", "growth_share"):  # nor is it stored who rang
        assert rows(f"SELECT * FROM {table}") == []
    family.ravi.client.post(f"{path}/called")
    assert seen(family.appa, group)["day"] == 3


def test_nobody_to_ring(family):
    path = f"/api/groups/{family.group['id']}/elder/called"
    assert family.amma.client.post(path).status_code == 404


def test_thirty_days_with_ordinary_lives(make_user, make_group, fake_clock):
    """A family that rings on Sundays and shares on most days finishes its plant. Under the
    old rule, everyone every day, the same family stayed a seed."""
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa, *(make_user(f"P{n}") for n in range(6))])
    for day in range(30):
        with db.write() as conn:
            if day % 7 == 0:
                tulsi.add(conn, group["id"], None, "call")
            elif day % 3:
                tulsi.add(conn, group["id"], amma.id, "moment")
                tulsi.add(conn, group["id"], appa.id, "moment", together=True)
        fake_clock.advance(days=1)
    now = seen(amma, group)
    assert now["day"] >= 25 and now["stage"] == 3


def test_we_talked_after_ringing_a_relative(family, make_group, make_user):
    without = make_group(family.amma, "Work", "friends", members=[family.ravi])
    called = f"/api/people/{family.appa.id}/called"
    assert family.amma.client.post(called).status_code == 204
    assert [seen(family.amma, g)["day"] for g in (family.group, without)] == [3, 1]
    assert family.amma.client.post(called).status_code == 204
    assert seen(family.amma, family.group)["day"] == 3  # once a day, however often it is said
    assert make_user("Stranger").client.post(called).status_code == 404


def test_the_word_of_who_talked_is_not_kept(family):
    before = everything()
    family.amma.client.post(f"/api/people/{family.appa.id}/called")
    known = json.dumps(before)
    for table, found in everything().items():
        for row in found:
            if table != "session" and json.dumps(row) not in known:
                assert family.amma.id not in json.dumps(row), (table, row)

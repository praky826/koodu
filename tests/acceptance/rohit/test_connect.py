"""Koodu Connect: consent first, no made-up news, and nothing about who else likes what."""

import json
from datetime import timedelta

import pytest
from helpers import rows
from koodu import clock, db
from koodu.features.connect import happenings, service


def likes(user, *interests, share=True, suggest=True):
    body = {"interests": dict.fromkeys(interests, 1), "share": share, "suggest": suggest}
    answer = user.client.put("/api/connect/profile", json=body)
    assert answer.status_code == 200
    return answer.json()


@pytest.fixture
def pair(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    return amma, appa, make_group(amma, "Home", members=[appa])


def topics(user, group):
    return user.client.get(f"/api/groups/{group['id']}/topics").json()


def test_nothing_is_guessed_without_interests(pair):
    amma, appa, group = pair
    likes(appa, "cricket")
    assert topics(amma, group) == {"on": True, "ready": False, "live": False, "topics": []}


def test_a_shared_interest_needs_the_other_ones_yes(pair):
    amma, appa, group = pair
    likes(amma, "cricket", share=False)
    likes(appa, "cricket", share=False)
    (one,) = topics(amma, group)["topics"]
    assert one["with"] is None
    likes(appa, "cricket", share=True)
    amma.client.post(f"/api/groups/{group['id']}/topics")
    assert topics(amma, group)["topics"][0]["with"] == "Appa"
    # Amma kept hers private, so Appa is told nothing about her.
    assert topics(appa, group)["topics"][0]["with"] is None
    likes(appa, "cricket", share=False)  # and a yes can be taken back
    assert all(t["with"] is None for t in topics(amma, group)["topics"])


def test_interests_never_cross_courtyards(pair, make_user, make_group):
    amma, _, group = pair
    friend = make_user("Friend")
    make_group(friend, "Others", members=[make_user("Someone")])
    likes(friend, "music")
    likes(amma, "music")
    assert "Friend" not in json.dumps(topics(amma, group))


def test_a_shared_topic_does_not_say_who_likes_it(pair):
    amma, appa, group = pair
    likes(amma, "food")
    likes(appa, "food")
    (one,) = topics(amma, group)["topics"]
    assert one["with"] == "Appa"
    assert appa.client.get(f"/api/topics/{one['id']}").status_code == 404
    amma.client.post(f"/api/topics/{one['id']}/share")
    seen = appa.client.get(f"/api/topics/{one['id']}").json()
    assert seen["with"] is None and seen["starter"] == one["starter"] and "state" not in seen
    assert "topic" in [
        i["kind"] for i in appa.client.get(f"/api/groups/{group['id']}/journal").json()["items"]
    ]


def test_no_topic_comes_twice_and_none_grows_the_plant(pair):
    amma, _, group = pair
    likes(amma, "science", "history")
    topics(amma, group)
    for _ in range(9):
        amma.client.post(f"/api/groups/{group['id']}/topics")
    keys = [r["key"] for r in rows("SELECT key FROM topic")]
    assert len(keys) == len(set(keys)) == 6
    assert len(topics(amma, group)["topics"]) == 3
    assert amma.client.get("/api/tulsi").json()[0]["pots"][0]["g"] == 0


def test_it_can_be_turned_off_saved_and_put_away(pair):
    amma, _, group = pair
    likes(amma, "travel")
    (one,) = topics(amma, group)["topics"]
    amma.client.post(f"/api/topics/{one['id']}/save")
    assert [t["id"] for t in amma.client.get("/api/topics/saved").json()] == [one["id"]]
    amma.client.post(f"/api/topics/{one['id']}/dismiss")
    assert topics(amma, group)["topics"] == []
    likes(amma, "travel", suggest=False)
    assert topics(amma, group)["on"] is False


def test_only_named_and_fresh_events_are_used(fake_clock):
    now = fake_clock.now()

    def add(id, status, retrieved, ends=None, **more):
        with db.write() as conn:
            happenings.keep(
                conn,
                id,
                id,
                "A named source",
                "https://example.org/x",
                status,
                retrieved_at=clock.iso(retrieved),
                categories=["cricket"],
                ends_at=clock.iso(ends) if ends else None,
                **more,
            )

    add("now", "live", now)
    add("old", "scheduled", now - timedelta(hours=7))
    add("over", "finished", now, now - timedelta(hours=3), description="It rained.")
    add("long over", "finished", now, now - timedelta(days=4))
    with db.read() as conn:
        found = {e["id"]: e["said"] for e in happenings.current(conn, ["cricket"], now)}
    assert set(found) == {"now", "over"} and found["over"].startswith("It is over now")
    with pytest.raises(ValueError), db.write() as conn:
        happenings.keep(conn, "x", "x", "", "https://a.b", "live", retrieved_at=clock.iso(now))


def test_the_written_topics_are_whole():
    assert set(service.bank()) == set(service.CATEGORIES)
    for listed in service.bank().values():
        for topic in listed:
            assert len(topic["follow"]) == 2 and topic["action"] in (
                "call",
                "memory",
                "moment",
                "game",
            )

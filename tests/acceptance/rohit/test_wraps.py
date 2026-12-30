"""Weekly wraps hold only what the group could already see, and forget what is deleted."""

import asyncio
import json
import uuid

import pytest
from koodu import clock, db
from koodu.features.ask import index


@pytest.fixture
def week(make_user, make_group, seed, fake_clock, tick):
    """A finished week with a loved moment, a shared memory and a private one."""
    amma, appa, out = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, members=[appa])
    now = clock.iso(clock.now())
    for id, caption in (("m1", "Map shaped dosa"), ("m2", "Terrace at dusk")):
        seed("moment", id=id, owner_id=amma.id, file=f"kept/{id}", caption=caption, created_at=now)
        seed("moment_group", moment_id=id, group_id=group["id"])
    seed("moment_react", moment_id="m1", user_id=appa.id, kind="laugh")
    for id, seen, text in (
        ("s1", "group", "We took the night train"),
        ("s2", "private", "Nobody knows I failed maths, and this is a long secret"),
        ("s3", "selected", "Only for Appa, a longer secret about the surprise party"),
    ):
        seed(
            "memory", id=id, author_id=amma.id, group_id=group["id"], text=text, title=text[:12],
            visibility=seen, created_at=now,
        )  # fmt: skip
    fake_clock.advance(days=4)
    tick()
    return amma, appa, out, group["id"]


def test_nothing_private_and_no_names_of_who_reacted(week):
    amma, appa, out, g = week
    assert any(w["ready"] and w["title"] for w in amma.client.get("/api/wraps").json())
    seen = amma.client.get(f"/api/groups/{g}/wrap-story")
    assert seen.status_code == 200, seen.text
    slides = {s["id"]: s for s in seen.json()["slides"]}
    assert slides["story"]["line"] == "We took the night train"
    assert slides["laughs"]["caption"] == "Map shaped dosa"
    assert "secret" not in seen.text and "Appa" not in seen.text
    with db.read() as conn:
        assert "secret" not in conn.execute("SELECT story_json FROM wrap_story").fetchone()[0]
    assert out.client.get(f"/api/groups/{g}/wrap-story").status_code == 404
    word = f"/api/words/wrap/{g}:{seen.json()['week_start']}:laughs"
    assert amma.client.get(word).status_code == 200
    assert out.client.get(word).status_code == 404


def test_almost_missed_is_the_viewers_own(week, seed):
    amma, appa, _, g = week
    url = f"/api/groups/{g}/wrap-story"
    ids = [s["id"] for s in appa.client.get(url).json()["slides"]]
    assert "missed" in ids
    assert "missed" not in [s["id"] for s in amma.client.get(url).json()["slides"]]
    seed("moment_seen", moment_id="m2", user_id=appa.id)
    assert "missed" not in [s["id"] for s in appa.client.get(url).json()["slides"]]


def test_taken_back_things_leave_the_wrap(week):
    amma, appa, _, g = week
    url = f"/api/groups/{g}/wrap-story"
    assert "dosa" in appa.client.get(url).text
    with db.write() as conn:
        conn.execute("DELETE FROM moment WHERE id = 'm1'")
        conn.execute("UPDATE memory SET visibility = 'private' WHERE id = 's1'")
    after = appa.client.get(url).text
    assert "dosa" not in after and "night train" not in after
    with db.read() as conn:
        kept = conn.execute("SELECT story_json FROM wrap_story").fetchone()
    assert kept is None or "dosa" not in kept[0]


# --- who you are closest with ----------------------------------------------------------


@pytest.fixture
def told(make_user, make_group, fake_clock, tick):
    """Echoes told by a few people, read as the running app reads them."""
    people = {n: make_user(n) for n in ("Lakshmi", "Suresh", "Arjun", "Meera")}
    group = make_group(people["Lakshmi"], members=[p for n, p in people.items() if n != "Lakshmi"])
    for user in people.values():
        user.client.put("/api/reading", json={"yes": True})

    def tell(by, text, visibility="group", to=()):
        data = {
            "g": group["id"], "client_id": str(uuid.uuid4()), "kind": "text", "text": text,
            "visibility": visibility, "to": json.dumps([people[n].id for n in to]),
        }  # fmt: skip
        response = people[by].client.post("/api/memories", data=data)
        assert response.status_code == 200, response.text
        return response.json()["id"]

    def page(name):
        """The week still going on, once everything told so far has been read."""
        asyncio.run(index.read_all())
        found = people[name].client.get("/api/wraps").json()[0]
        week = found["so_far"]["week_start"]
        story = people[name].client.get(f"/api/groups/{group['id']}/wrap-story?week={week}")
        assert story.status_code == 200, story.text
        slides = story.json()["slides"]
        assert found["so_far"]["count"] == len([s for s in slides if s["type"] != "closest"])
        return next((s for s in slides if s["type"] == "closest"), None)

    return people, tell, page


def test_each_person_gets_their_own_closest(told):
    people, tell, page = told
    tell("Arjun", "Meera taught me to cycle.")
    tell("Lakshmi", "Meera and Arjun ate nine mangoes.")
    tell("Suresh", "Lakshmi sang to me at night.")
    tell("Lakshmi", "Suresh was a quiet boy.")
    meera, suresh = page("Meera"), page("Suresh")
    assert (meera["name"], meera["n"]) == ("Arjun", 2)
    assert [one["name"] for one in meera["also"]] == ["Lakshmi"]
    assert "cycle" in meera["quote"] and meera["by"] == "Arjun"
    assert (suresh["name"], suresh["n"], suresh["also"]) == ("Lakshmi", 2, [])


def test_one_echo_is_too_little(told):
    _, tell, page = told
    tell("Arjun", "Meera taught me to cycle.")
    assert page("Meera") is None and page("Suresh") is None


def test_echoes_not_for_everyone_never_count(told):
    _, tell, page = told
    tell("Arjun", "Meera taught me to cycle.")
    tell("Arjun", "Meera broke the blue vase.", "private")
    tell("Arjun", "Meera planned the surprise.", "selected", ["Meera"])
    assert page("Meera") is None and page("Arjun") is None


def test_a_no_and_a_block_take_it_away(told):
    people, tell, page = told
    tell("Arjun", "Meera taught me to cycle.")
    tell("Arjun", "Meera sang at the temple.")
    assert page("Meera")["name"] == "Arjun"
    people["Arjun"].client.put("/api/reading", json={"yes": False})
    assert page("Meera") is None
    people["Arjun"].client.put("/api/reading", json={"yes": True})
    assert page("Meera")["name"] == "Arjun"
    with db.write() as conn:
        conn.execute(
            "INSERT INTO block(user_id, blocked_id) VALUES (?, ?)",
            (people["Arjun"].id, people["Meera"].id),
        )
    assert page("Meera") is None

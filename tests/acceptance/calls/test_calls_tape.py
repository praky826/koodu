"""Recording a group call: only those who say yes, only their own words, and nothing kept that
they did not keep. The AI is the sample; tools and eval measure real answers."""

import asyncio

import pytest
from helpers import listening, mentions, rows, wav
from koodu import ai, db
from koodu.ai import ask
from koodu.features.ask import index
from koodu.features.ask.graph import Graph
from koodu.features.calls import tape

SAID = {
    "Amma": "The wedding is on the ninth of April in Madurai, and Raman is bringing the sweets.",
    "Appa": "I sold the old scooter to Basavaraj on Sunday and I miss it already, really.",
}


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        group = make_group(amma, members=[appa, ravi])
        path = f"/api/groups/{group['id']}/call"

    for user in (Family.amma, Family.appa, Family.ravi):
        assert user.client.put("/api/reading", json={"yes": True}).status_code == 200
    return Family


@pytest.fixture
def heard(monkeypatch):
    words = {}

    async def hear(audio, names, ctx):
        return ai.AiResult(words[ctx.user_id], "sarvam")

    monkeypatch.setattr(ask, "hear", hear)
    return words


def answer(family, user, yes=True):
    response = user.client.post(f"{family.path}/tape", json={"yes": yes})
    assert response.status_code == 200, response.text
    return response.json()["tape"]


def say(family, user, id, ago=0):
    return user.client.post(
        f"{family.path}/tape/{id}/piece",
        data={"len_s": 5, "ago_s": ago},
        files={"audio": ("a.wav", wav(1), "audio/wav")},
    )


def join(family, *users):
    for user in users:
        assert user.client.post(family.path).status_code == 200


def calls(family, user):
    response = user.client.get(f"{family.path}/notes")
    assert response.status_code == 200
    return response.json()["calls"]


@pytest.fixture
def recorded(family, heard, tick):
    """Amma and Appa said yes, Ravi was there and did not."""
    join(family, family.amma, family.appa, family.ravi)
    id = answer(family, family.amma)["id"]
    answer(family, family.appa)
    for user, name in ((family.amma, "Amma"), (family.appa, "Appa")):
        heard[user.id] = SAID[name]
        assert say(family, user, id).json() == {"heard": True}
    assert family.ravi.client.post(f"{family.path}/tape/stop").json() == {"tape": None}
    for user in (family.amma, family.appa):
        assert user.client.post(f"{family.path}/tape/{id}/done").status_code == 204
    asyncio.run(tape.write_all())
    return id


def test_only_those_who_say_yes_are_recorded(family, heard):
    join(family, family.amma, family.appa)
    with listening(family.appa) as appa:
        id = answer(family, family.amma)["id"]
        assert "tape" in appa.types()
    heard[family.appa.id] = SAID["Appa"]
    # Appa sees that it is on, and that they are not in it. Their sound is refused.
    beat = family.appa.client.post(f"{family.path}/beat").json()
    assert beat["tape"] == {"id": id, "mine": False}
    assert say(family, family.appa, id).status_code == 404
    assert rows("SELECT * FROM call_line") == []
    # A no is written nowhere.
    assert answer(family, family.appa, yes=False) == {"id": id, "mine": False}
    assert [r["user_id"] for r in rows("SELECT * FROM call_yes")] == [family.amma.id]


def test_a_yes_taken_back_takes_the_words(family, heard):
    join(family, family.amma, family.appa)
    id = answer(family, family.amma)["id"]
    answer(family, family.appa)
    heard[family.appa.id] = SAID["Appa"]
    say(family, family.appa, id)
    answer(family, family.appa, yes=False)
    assert rows("SELECT * FROM call_line") == []
    assert say(family, family.appa, id).status_code == 404
    answer(family, family.amma, yes=False)  # the last one out
    assert rows("SELECT * FROM call_tape") == []


def test_each_sees_only_their_own_words(family, recorded):
    for user, name, other in ((family.amma, "Amma", "Appa"), (family.appa, "Appa", "Amma")):
        (call,) = calls(family, user)
        assert call["ready"] and [n["words"] for n in call["notes"]] == [SAID[name]]
        assert SAID[other] not in str(call)
    assert calls(family, family.ravi) == []
    (note,) = calls(family, family.amma)[0]["notes"]
    path = f"{family.path}/notes/{note['id']}"
    for user in (family.appa, family.ravi):
        assert user.client.post(f"{path}/keep", json={"words": "x"}).status_code == 404
        assert user.client.delete(path).status_code == 404
    assert rows("SELECT * FROM memory") == []  # nothing is an echo yet
    assert not any("webm" in str(r) or "wav" in str(r) for r in rows("SELECT * FROM media_file"))


def keep(family, user, **more):
    note = calls(family, user)[0]["notes"][0]
    response = user.client.post(
        f"{family.path}/notes/{note['id']}/keep", json={"words": note["words"], **more}
    )
    assert response.status_code == 200, response.text
    return response.json()["memory"]


def test_who_can_open_and_search_what_is_kept(family, recorded):
    amma = keep(family, family.amma)  # those recorded, unless they say otherwise
    appa = keep(family, family.appa, to="courtyard")
    asyncio.run(index.read_all())

    def found(user):
        with db.read() as conn:
            graph = Graph(conn, user.id, family.group["id"])
            return {id for id in graph.echoes if graph.echo(id)["call"]}

    assert found(family.appa) == found(family.amma) == {amma, appa}
    assert found(family.ravi) == {appa}
    assert family.ravi.client.get(f"/api/memories/{amma}").status_code == 404
    # It can be changed later, as with any echo, and deleting it takes it off the map.
    change = family.amma.client.patch(f"/api/memories/{amma}", json={"visibility": "group"})
    assert change.status_code == 200 and found(family.ravi) == {amma, appa}
    assert family.amma.client.delete(f"/api/memories/{amma}").status_code < 300
    assert found(family.appa) == {appa}
    assert not rows("SELECT * FROM call_echo WHERE memory_id = ?", amma)


def test_what_is_not_kept_goes(family, recorded, fake_clock, tick):
    id = calls(family, family.amma)[0]["id"]
    assert family.amma.client.post(f"{family.path}/tape/{id}/seen").status_code == 204
    assert calls(family, family.amma) == [] and calls(family, family.appa)
    fake_clock.advance(days=8)
    tick()
    assert calls(family, family.appa) == [] and rows("SELECT * FROM call_tape") == []
    assert mentions(SAID["Amma"], SAID["Appa"]) == []


def test_leaving_the_courtyard_takes_the_words(family, recorded):
    db_rows = rows("SELECT * FROM call_note WHERE user_id = ?", family.appa.id)
    assert db_rows
    left = family.appa.client.post(f"/api/groups/{family.group['id']}/leave")
    assert left.status_code < 300, left.text
    assert not rows("SELECT * FROM call_note WHERE user_id = ?", family.appa.id)
    assert not rows("SELECT * FROM call_yes WHERE user_id = ?", family.appa.id)


def test_it_ends_with_the_call(family, heard, fake_clock, tick):
    join(family, family.amma, family.appa)
    id = answer(family, family.amma)["id"]
    heard[family.amma.id] = SAID["Amma"]
    say(family, family.amma, id)
    family.amma.client.post(f"{family.path}/leave")
    # Appa is still talking, but nobody who agreed is left.
    assert family.appa.client.post(f"{family.path}/beat").json()["tape"] is None
    assert say(family, family.amma, id).status_code == 200  # the last piece still arrives
    fake_clock.advance(50)
    tick()
    asyncio.run(tape.write_all())
    assert calls(family, family.amma)[0]["ready"]


def test_a_stranger_sees_nothing(family, recorded, make_user):
    stranger = make_user("Stranger")
    for path in ("notes", "starters"):
        assert stranger.client.get(f"{family.path}/{path}").status_code == 404
    assert stranger.client.post(f"{family.path}/tape", json={"yes": True}).status_code == 404
    assert stranger.client.post(f"{family.path}/tape/stop").status_code == 404


def test_a_starter_comes_only_from_what_is_kept(family, recorded):
    db_note = rows("SELECT * FROM call_note WHERE user_id = ?", family.amma.id)[0]
    with db.write() as conn:
        conn.execute(
            "UPDATE call_note SET starter = 'Who else came?' WHERE id = ?", (db_note["id"],)
        )
    path = f"{family.path}/starters"
    assert family.amma.client.get(path).json() == []
    keep(family, family.amma)
    assert [s["text"] for s in family.appa.client.get(path).json()] == ["Who else came?"]
    assert family.amma.client.get(path).json() == []  # not about their own words
    assert family.ravi.client.get(path).json() == []


def test_the_group_call_has_no_camera(family):
    answer = family.amma.client.post(family.path).json()
    assert answer["tape"] is None and "video" not in answer


def test_deleting_all_i_said_takes_what_i_kept_too(family, recorded):
    amma, appa = keep(family, family.amma), keep(family, family.appa)
    path = f"{family.path}/tape/{recorded}"
    assert family.ravi.client.delete(path).status_code == 404
    assert family.amma.client.delete(path).status_code == 204
    assert [r["id"] for r in rows("SELECT id FROM memory")] == [appa] and amma != appa
    assert mentions(SAID["Amma"]) == []

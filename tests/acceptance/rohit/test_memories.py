"""Family memories: who may see one, and what is left when it goes."""

import json
import uuid

import pytest
from helpers import rows, stored_files, wav


@pytest.fixture
def family(make_user, make_group):
    amma, appa, anna, other = (make_user(n) for n in ("Amma", "Appa", "Anna", "Other"))
    group = make_group(amma, members=[appa, anna])
    make_group(other)
    return amma, appa, anna, other, group


def tell(user, group, visibility="private", to=(), voice=False, **extra):
    data = {
        "g": group["id"],
        "client_id": str(uuid.uuid4()),
        "kind": "voice" if voice else "text",
        "visibility": visibility,
        "to": json.dumps(list(to)),
        "lang": "en",
        **extra,
    }
    files = {}
    if voice:
        data["len_s"] = "1"
        files = {"audio": ("a.wav", wav(1), "audio/wav")}
    else:
        data.setdefault("text", "The mango tree behind our old school.")
    return user.client.post("/api/memories", data=data, files=files or None)


def told(*args, **kwargs) -> str:
    response = tell(*args, **kwargs)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def sees(user, id, audio=False) -> list[bool]:
    paths = [f"/api/memories/{id}", f"/api/words/memory/{id}?lang=en"]
    if audio:
        paths.append(f"/api/memories/{id}/audio")
    answers = [user.client.get(p).status_code for p in paths]
    assert set(answers) <= {200, 404}
    listed = id in [m["id"] for m in user.client.get("/api/memories").json()]
    return [a == 200 for a in answers] + [listed]


def test_private_is_invisible_to_everyone_else(family):
    amma, appa, _, other, group = family
    id = told(amma, group, voice=True)
    assert all(sees(amma, id, audio=True))
    assert not any(sees(appa, id, audio=True)) and not any(sees(other, id, audio=True))
    # Without a choice it is private.
    unsaid = tell(amma, group, visibility="private").json()
    assert unsaid["visibility"] == "private"
    assert appa.client.patch(f"/api/memories/{id}", json={"title": "x"}).status_code == 404
    assert appa.client.delete(f"/api/memories/{id}").status_code == 404
    assert tell(appa, group, reply_to=id).status_code == 404


def test_selected_only_reaches_the_chosen(family):
    amma, appa, anna, other, group = family
    id = told(amma, group, "selected", [appa.id])
    assert all(sees(appa, id)) and not any(sees(anna, id))
    assert "to" not in appa.client.get(f"/api/memories/{id}").json()  # nor who else was chosen
    assert tell(amma, group, "selected", [other.id]).status_code == 404
    reply = told(appa, group, reply_to=id)
    assert not any(sees(anna, reply))
    assert sees(amma, reply)[0]


def test_another_group_gets_404(family):
    amma, appa, _, other, group = family
    id = told(amma, group, "group")
    assert all(sees(appa, id)) and not any(sees(other, id))
    assert tell(other, group, "group").status_code == 404
    assert other.client.get(f"/api/memories?g={group['id']}").status_code == 404
    assert other.client.get(f"/api/memories/question?g={group['id']}").status_code == 404


def test_delete_takes_the_recording_words_and_replies(family, settings):
    amma, appa, _, _, group = family
    before = stored_files(settings)
    id = told(amma, group, "group", voice=True)
    told(appa, group, reply_to=id, voice=True)
    assert len(stored_files(settings) - before) == 2
    assert amma.client.delete(f"/api/memories/{id}").status_code == 204
    assert stored_files(settings) == before
    assert not rows("SELECT * FROM memory") and not rows("SELECT * FROM media_file")
    assert not rows("SELECT * FROM event WHERE kind = 'memory'")


def test_only_a_shared_memory_grows_the_plant(family):
    amma, appa, _, _, group = family
    told(amma, group)
    told(amma, group, "selected", [appa.id])
    assert not rows("SELECT * FROM event") and not rows("SELECT * FROM growth_day")
    id = told(amma, group, "group")
    assert len(rows("SELECT * FROM event WHERE kind = 'memory'")) == 1
    grown = rows("SELECT score FROM growth_day")[0]["score"]
    assert grown > 0
    # Taking it back removes the event and keeps the growth.
    amma.client.patch(f"/api/memories/{id}", json={"visibility": "private"})
    assert not rows("SELECT * FROM event WHERE kind = 'memory'")
    assert rows("SELECT score FROM growth_day")[0]["score"] == grown
    assert not any(sees(appa, id))


def test_a_reply_goes_private_with_its_memory(family):
    amma, appa, anna, _, group = family
    id = told(amma, group, "group")
    reply = told(appa, group, reply_to=id)
    assert sees(anna, reply)[0]
    amma.client.patch(f"/api/memories/{id}", json={"visibility": "private"})
    assert not any(sees(anna, reply))
    assert rows("SELECT visibility FROM memory WHERE id = ?", reply)[0]["visibility"] == "private"


def test_edited_words_replace_the_sample(family):
    amma, _, _, _, group = family
    id = told(amma, group, voice=True)
    made = amma.client.get(f"/api/memories/{id}").json()
    assert made["state"] == "ready" and made["source"] == "fake"
    done = amma.client.patch(f"/api/memories/{id}", json={"words": "My own words"}).json()
    assert done["words"] == "My own words" and done["source"] == "own" and not done["summary"]

"""The grandparent's own voice: kept only after a yes, heard only by the family, gone with them."""

import asyncio

import pytest
from koodu import ai, config, db
from koodu.features.elder import routes, talk

PIN = "482913"
SOUND = b"RIFF0000WAVEfmt their own voice"


def _files():
    kept = config.settings().data / "kept"
    return sorted(p.name for p in kept.glob("*.wav")) if kept.is_dir() else []


@pytest.fixture
def family(make_user, make_group, seed, monkeypatch):
    asha, ravi, other = make_user("Asha"), make_user("Ravi"), make_user("Other")
    group = make_group(asha, members=[ravi])
    seed(
        "elder",
        id="ajji",
        group_id=group["id"],
        name="Ajji",
        lang="en",
        added_by=asha.id,
        consent="yes",
    )

    def call(*answers):
        """One `models` call held by Asha. Each answer is what Saaras would have written."""
        with db.write() as conn:
            conn.execute(
                "INSERT INTO elder_call(id, elder_id, kind, mode, started_by, placed_at)"
                " VALUES ('c', 'ajji', 'news', 'models', ?, ?)",
                (asha.id, routes.clock.iso(routes.clock.now())),
            )
        keys = "consent_no ask_message ask_call ask_time sent bye urgent read_back_voice who"
        lines = {key: key for key in keys.split()} | {"read_back": "{message}?"}
        lines["read_back_voice"] = "in your own voice: {message}?"
        talk.begin("c", talk.Talk("en", "news", "hello", "NEWS", lines))
        said = []
        for words in answers:

            async def heard(*_args, words=words, **_more):
                return ai.AiResult(words, "fake")

            monkeypatch.setattr(ai, "transcribe", heard)
            sound = {"audio": ("a.wav", SOUND, "audio/wav")}
            answer = asha.client.post("/api/elder-calls/c/turn", files=sound)
            assert answer.status_code == 200, answer.text
            said.append(answer.json()["say"])
        return said

    def notes(user):
        items = user.client.get(f"/api/groups/{group['id']}/snaps").json()["items"]
        return [item for item in items if item["kind"] == "elder"]

    return asha, ravi, other, group, call, notes


def test_a_yes_keeps_their_voice_for_the_family_only(family):
    asha, ravi, other, group, call, notes = family
    said = call("yes", "Eat properly", "yes", "no")
    assert said[1] == "in your own voice: Eat properly?"
    (note,) = notes(ravi)
    assert note["text"] == "Eat properly"
    heard = ravi.client.get(note["voice_url"])
    assert heard.status_code == 200 and heard.content == SOUND
    assert "no-store" in heard.headers["cache-control"]
    assert other.client.get(note["voice_url"]).status_code == 404
    assert len(_files()) == 1  # the yes, the no and the greeting are not kept
    assert asha.client.delete(f"/api/groups/{group['id']}/elder").status_code == 204
    assert _files() == [] and ravi.client.get(note["voice_url"]).status_code == 404


def test_without_a_yes_nothing_is_kept(family):
    *_, call, notes = family
    call("yes", "Eat properly", "no", "no")
    assert _files() == [] and notes(family[0]) == []


def test_the_voice_goes_with_the_account_that_held_the_phone(family):
    asha, ravi, _, _, call, notes = family
    call("yes", "Eat properly", "yes", "no")
    assert asha.client.request("DELETE", "/api/me", json={"pin": PIN}).status_code == 204
    assert _files() == []
    (note,) = notes(ravi)
    assert note["text"] == "Eat properly" and "voice_url" not in note


def test_a_line_is_ready_before_it_is_needed(monkeypatch):
    made = []

    async def speak(text, *_args, **_more):
        made.append(text)
        return ai.AiResult(b"sound", "sarvam")

    monkeypatch.setattr(ai, "speak", speak)
    held = talk.Talk(
        "en", "news", "hello", "NEWS", {"ask_message": "", "ask_call": "", "ask_time": ""}
    )

    async def run():
        talk.prepare(held, "hello", ai.Ctx("agent"))
        await asyncio.sleep(0)
        assert made == ["hello"]
        return await talk.voice(held, "hello", ai.Ctx("agent"))

    assert asyncio.run(run()) and made == ["hello"]

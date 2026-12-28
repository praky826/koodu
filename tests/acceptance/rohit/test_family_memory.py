"""The whole way: a photo is shared, a grandparent hears of it, asks, and asks to be phoned."""

import pytest
from conftest import settings_for
from family_help import share, tell
from helpers import add_elder, mentions, pushes, rows, run, use_env
from koodu import db


@pytest.fixture
def settings(tmp_path, monkeypatch):
    return settings_for(tmp_path / "data", **use_env(monkeypatch, VOICE_MODE="models"))


def test_from_a_photo_to_a_call_back(make_user, make_group, new_client, fake_clock):
    # A family with four people and a grandparent.
    ananya, arjun, meera = make_user("Ananya"), make_user("Arjun"), make_user("Meera")
    group = make_group(ananya, members=[arjun, meera])
    g = f"/api/groups/{group['id']}"
    assert add_elder(ananya, group).status_code == 200
    run("UPDATE elder SET consent = 'yes'")

    # Photos, one of them with no words: a computer looks at it once.
    birthday = share(ananya, group, caption="Birthday cake with four candles")
    fake_clock.advance(60)
    silent = share(arjun, group)
    tell(meera, group, "Exams begin on Monday and I am ready.")

    # Under the photo the family sees something to ask.
    starter = meera.client.post(f"{g}/elder/starters/{birthday}").json()
    assert starter["text"].endswith("?") and starter["source"] == "fake"
    assert meera.client.post(f"{g}/elder/starters/{silent}").json()["text"].endswith("?")
    assert rows("SELECT * FROM moment_shows WHERE moment_id = ?", silent)

    # The call: greeting, news, and a question about the photo.
    call = meera.client.post(f"{g}/elder/play").json()
    assert call["mode"] == "models" and "Birthday cake with four candles" in call["news"]
    path = f"/api/elder-calls/{call['call_id']}"

    def say(text="", **extra):
        answer = meera.client.post(f"{path}/turn", data={"text": text, **extra})
        assert answer.status_code == 200, answer.text
        return answer.json()

    say(start="true")
    assert call["starter"] in say("yes")["say"]

    # She asks: two hops, then "she", then a story somebody told.
    said = say("Who shared that birthday photo, and what did they write?")["say"]
    assert "Ananya" in said and "Birthday cake with four candles" in said
    assert "Exams begin on Monday" in say("What did Meera say about her exams?")["say"]
    assert "only know what the family has shared" in say("Who shared the wedding photo?")["say"]

    # She asks to be phoned. Until her yes the family is told nothing.
    assert say("Ask Ananya to call me")["say"] == "Shall I ask Ananya to phone you?"
    assert not ananya.client.get(f"{g}/elder").json()["wants_call"]
    say("yes")
    last = say("After seven in the evening")
    # Back to what was open. The photo is not brought up a second time.
    assert last["listen"] and last["say"].endswith("Would you like to tell them anything?")
    assert say("no")["listen"] is False

    # The family receives it, and only Ananya learns that it was she who was asked for.
    for who in (ananya, arjun, meera):
        card = who.client.get(f"{g}/elder").json()
        assert card["wants_call"] and card["call_time"]["text"] == "After seven in the evening"
        assert card.get("asked_for_you", False) is (who is ananya)
        assert "call_who" not in card
    assert {p["user_id"] for p in pushes("elder_call_me")} == {ananya.id, arjun.id, meera.id}
    assert "Ananya" not in str([p["vars_json"] for p in pushes("elder_call_me")])
    assert rows("SELECT * FROM elder_note") == []  # no message was agreed to

    # Nothing she asked is kept, and the request goes when somebody has rung.
    assert mentions("wedding photo", "her exams") == []
    assert arjun.client.post(f"{g}/elder/called").status_code == 204
    assert not ananya.client.get(f"{g}/elder").json()["wants_call"]
    assert rows("SELECT * FROM elder_call_who") == []


def test_the_card_forgets_someone_who_left(make_user, make_group):
    ananya, arjun = make_user("Ananya"), make_user("Arjun")
    group = make_group(ananya, members=[arjun])
    add_elder(ananya, group)
    run("INSERT INTO elder_call_who SELECT id, ? FROM elder", arjun.id)
    assert arjun.client.request("DELETE", "/api/me", json={"pin": "482913"}).is_success
    assert rows("SELECT * FROM elder_call_who") == []


def test_an_older_database_gets_the_new_tables(new_client):
    """They are added at the next start, and nothing else needs them to be there before."""
    new_client()
    new = {"moment_shows", "talk_starter", "elder_call_who"}
    for table in new:
        run(f"DROP TABLE {table}")
    db.init()
    names = {row["name"] for row in rows("SELECT name FROM sqlite_master WHERE type = 'table'")}
    assert new <= names

"""The grandparent's card and the call played inside the app (R18, R19, R20, R21)."""

import json

import pytest
from conftest import settings_for
from helpers import (
    add_elder,
    agent_env,
    let_go,
    local,
    mentions,
    pretend_sarvam,
    pushes,
    rows,
    run,
    sent_photo,
)
from koodu import config, db, events, i18n

CARD = {"name", "lang", "phone_masked", "status", "news_ready", "wants_call", "mode"}
OUTCOME = {
    "connected": True,
    "consent_given": True,
    "heard_news": True,
    "message": "",
    "message_confirmed": False,
    "wants_call": False,
    "stop": False,
    "duration_s": 60,
    "message_lang": "en",
}


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        group = make_group(amma, members=[appa, ravi])

    return Family


def card(user, group) -> dict:
    response = user.client.get(f"/api/groups/{group['id']}/elder")
    assert response.status_code == 200, f"GET /elder -> {response.status_code}"
    return response.json()


def play(user, group) -> dict:
    response = user.client.post(f"/api/groups/{group['id']}/elder/play")
    assert response.status_code == 200, f"POST /elder/play -> {response.status_code}"
    return response.json()


def finish(user, call, **outcome):
    path = f"/api/elder-calls/{call['call_id']}/finish"
    return user.client.post(path, json=OUTCOME | outcome)


def greeting(key, group, adder="Amma"):
    vars = {"elder": "Ajji", "adder": adder, "group": group["name"]}
    return i18n.text("en", f"elder.{key}", vars)


@pytest.mark.covers("R18")
def test_adding_a_grandparent(family, make_user):
    assert card(family.amma, family.group)["status"] == "none"
    response = add_elder(family.amma, family.group)
    assert response.status_code == 200, f"POST /elder -> {response.status_code}"
    mine, theirs = card(family.amma, family.group), card(family.appa, family.group)
    assert set(mine) <= CARD and set(theirs) <= CARD
    assert (mine["name"], mine["lang"], mine["status"]) == ("Ajji", "en", "asking")
    assert (mine["wants_call"], mine["mode"]) == (False, "fake")
    # Only the member who typed the number sees any of it, and never all of it.
    assert mine["phone_masked"] and not theirs.get("phone_masked")
    assert "5550000001" not in mine["phone_masked"].replace(" ", "")
    assert family.ravi.client.get("/api/groups").json()[0]["has_elder"] is True
    (stored,) = rows("SELECT * FROM elder")
    assert stored["consent"] == "pending" and stored["phone_enc"] and stored["phone_hash"]
    assert mentions("5550000001", "55500 00001") == []
    stranger = make_user("Stranger")
    path = f"/api/groups/{family.group['id']}/elder"
    assert stranger.client.get(path).status_code == 404
    assert stranger.client.delete(path).status_code == 404
    assert stranger.client.post(f"{path}/play").status_code == 404
    assert add_elder(stranger, family.group).status_code == 404


@pytest.mark.covers("R18")
def test_what_is_refused(family):
    assert add_elder(family.amma, family.group, asked=False).status_code == 400
    assert add_elder(family.amma, family.group, phone="12345").status_code == 400
    assert add_elder(family.amma, family.group, phone="ring Ajji").status_code == 400
    assert add_elder(family.amma, family.group, name=" ").status_code == 400
    assert add_elder(family.amma, family.group, lang="ur").status_code == 400  # not a call language
    assert rows("SELECT * FROM elder") == []
    assert add_elder(family.amma, family.group, lang="as").status_code == 200
    assert add_elder(family.appa, family.group, phone="+91 55500 00002").status_code == 409
    assert len(rows("SELECT * FROM elder")) == 1


@pytest.mark.covers("R18")
def test_removing_the_grandparent(family):
    assert add_elder(family.amma, family.group).status_code == 200
    path = f"/api/groups/{family.group['id']}/elder"
    assert family.amma.client.delete(path).status_code < 300
    assert rows("SELECT * FROM elder") == []
    assert card(family.amma, family.group)["status"] == "none"
    assert add_elder(family.amma, family.group).status_code == 200  # and the number is free again


@pytest.mark.covers("R21", "R19", "R20", "R26")
def test_playing_it_in_the_app(family, fake_clock, tick):
    sent_photo(family.appa, "snap", family.group, caption="Hot dosa")
    let_go(fake_clock, tick)
    assert add_elder(family.amma, family.group).status_code == 200
    due = rows("SELECT next_due FROM elder")
    assert card(family.ravi, family.group)["news_ready"] is True
    call = play(family.ravi, family.group)
    assert call["mode"] == "fake"
    assert call["first_message"] == greeting("greet_consent", family.group)
    assert "Appa shared a photo: Hot dosa." in call["news"]
    lines = json.dumps(call["lines"], ensure_ascii=False)
    for key in ("ask_message", "bye"):
        assert greeting(key, family.group) in lines
    done = finish(family.ravi, call, message="Eat on time", message_confirmed=True)
    assert done.status_code == 204, done.text
    (note,) = [
        item
        for item in family.appa.client.get(f"/api/groups/{family.group['id']}/snaps").json()[
            "items"
        ]
        if item["kind"] == "elder"
    ]
    assert (note["elder_name"], note["text"], note["lang"]) == ("Ajji", "Eat on time", "en")
    assert note["via"] == "Ravi"
    assert {i["user_id"] for i in pushes("elder_message")} <= {
        u.id for u in (family.amma, family.appa, family.ravi)
    }
    assert pushes("elder_message")
    assert "Eat on time" not in json.dumps(pushes("elder_message"))
    # Her own words are not news for her, so there is nothing new now.
    again = family.ravi.client.post(f"/api/groups/{family.group['id']}/elder/play")
    assert again.status_code == 409 and again.json()["error"]["code"] == "nothing_new"
    assert card(family.ravi, family.group)["news_ready"] is False
    assert rows("SELECT next_due FROM elder") == due


@pytest.mark.covers("R21")
def test_the_second_play_only_brings_the_news(family, fake_clock, tick):
    assert add_elder(family.amma, family.group).status_code == 200
    sent_photo(family.appa, "snap", family.group, caption="One")
    let_go(fake_clock, tick)
    call = play(family.ravi, family.group)
    assert finish(family.ravi, call).status_code == 204
    assert card(family.amma, family.group)["status"] == "on"
    sent_photo(family.appa, "snap", family.group, caption="Two")
    let_go(fake_clock, tick)
    call = play(family.appa, family.group)
    assert call["first_message"] == greeting("greet_news", family.group)
    assert "Two" in call["news"] and "One" not in call["news"]


@pytest.mark.covers("R21")
def test_only_who_started_it_can_finish_it(family, make_user):
    assert add_elder(family.amma, family.group).status_code == 200
    call = play(family.ravi, family.group)
    words = {"message": "Made up", "message_confirmed": True}
    for other in (family.amma, make_user("Stranger")):
        assert finish(other, call, **words).status_code == 404
    assert rows("SELECT * FROM elder_note") == []
    assert finish(family.ravi, call, **words).status_code == 204
    assert finish(family.ravi, call, **words).status_code < 500
    assert len(rows("SELECT * FROM elder_note")) == 1


@pytest.mark.covers("R20")
def test_a_message_needs_a_clear_yes(family):
    assert add_elder(family.amma, family.group).status_code == 200
    call = play(family.ravi, family.group)
    done = finish(family.ravi, call, message="Half a thought", message_confirmed=False)
    assert done.status_code == 204
    assert mentions("Half a thought") == [] and pushes("elder_message") == []


@pytest.mark.covers("R20")
def test_would_like_a_call_until_the_family_calls(family):
    assert add_elder(family.amma, family.group).status_code == 200
    call = play(family.ravi, family.group)
    assert finish(family.ravi, call, wants_call=True).status_code == 204
    assert card(family.appa, family.group)["wants_call"] is True
    assert pushes("elder_call_me")
    with db.write() as conn:
        events.record(conn, family.group["id"], "task")
    assert card(family.appa, family.group)["wants_call"] is True
    with db.write() as conn:
        events.record(conn, family.group["id"], "call")
    assert card(family.appa, family.group)["wants_call"] is False


@pytest.mark.covers("R18")
def test_stop_and_no_in_the_app(family, make_group):
    assert add_elder(family.amma, family.group).status_code == 200
    call = play(family.ravi, family.group)
    assert finish(family.ravi, call, stop=True).status_code == 204
    (stopped,) = rows("SELECT * FROM elder")
    assert stopped["consent"] == "stopped"
    assert not stopped["phone_enc"] and not stopped["phone_hash"]
    assert card(family.amma, family.group)["status"] == "off"

    other = make_group(family.amma, "Amma's side", "family")
    assert add_elder(family.amma, other).status_code == 200  # the number is free again
    call = play(family.amma, other)
    assert finish(family.amma, call, consent_given=False, heard_news=False).status_code == 204
    (said_no,) = rows("SELECT * FROM elder WHERE group_id = ?", other["id"])
    assert said_no["consent"] == "no"
    assert not said_no["phone_enc"] and not said_no["phone_hash"]
    assert card(family.amma, other)["status"] == "off"


@pytest.mark.covers("R18")
def test_a_friends_group_cannot_add_a_grandparent(family, make_group):
    friends = make_group(family.amma, "Friends", "friends")
    assert add_elder(family.amma, friends).status_code == 404
    assert rows("SELECT id FROM elder") == []
    assert card(family.amma, friends)["status"] == "none"
    # One added before friends groups lost it can still be seen and removed.
    assert add_elder(family.amma, family.group).status_code == 200
    run("UPDATE elder SET group_id = ?", friends["id"])
    assert card(family.amma, friends)["status"] != "none"
    assert family.amma.client.delete(f"/api/groups/{friends['id']}/elder").status_code == 204
    assert rows("SELECT id FROM elder") == []


@pytest.mark.covers("R18", "R21")
def test_a_yes_in_the_app_is_no_yes_to_phone_calls(family, settings, monkeypatch, fake_clock, tick):
    assert add_elder(family.amma, family.group).status_code == 200
    call = play(family.ravi, family.group)
    assert finish(family.ravi, call).status_code == 204
    # Phones are switched on later, on the same data.
    config.use(settings_for(settings.data, **agent_env(monkeypatch, "phone")))
    fake_clock.set(local("2026-12-24 12:00"))
    sent_photo(family.appa, "snap", family.group, caption="New")
    let_go(fake_clock, tick)
    run("UPDATE elder SET next_due = '2026-12-24'")
    fake_clock.set(local("2026-12-24 18:00"))
    with pretend_sarvam() as sarvam:
        tick()
    for body in sarvam.dialled:
        assert body["app_config"]["agent_variables"]["call_kind"] == "consent"


class TestWeb:
    """The browser talks to the agent through our proxy, which adds the key."""

    @pytest.fixture
    def settings(self, tmp_path, monkeypatch):
        return settings_for(tmp_path / "data", **agent_env(monkeypatch, "web"))

    @pytest.mark.covers("R21")
    def test_the_key_stays_here_and_nothing_else_is_proxied(self, family, new_client):
        assert add_elder(family.amma, family.group).status_code == 200
        with pretend_sarvam() as sarvam:
            answer = family.ravi.client.post(f"/api/groups/{family.group['id']}/elder/play")
            assert answer.status_code == 200
            assert answer.json()["mode"] == "web"
            assert "made-up-agent" not in answer.text
            sarvam.requests.clear()
            dial = "/api/voice/api/outbounds/v1/orgs/org/workspaces/space/outbounds"
            for path in (dial, "/api/voice/api/analytics/v1/org/space/app/attempts"):
                for client in (family.ravi.client, new_client()):
                    assert client.post(path, json={}).status_code >= 400
                    assert client.get(path).status_code >= 400
            assert sarvam.requests == []

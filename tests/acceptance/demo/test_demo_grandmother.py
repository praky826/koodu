"""The visitor of a demo answers the call as the grandmother; no phone ever rings."""

import dataclasses

import pytest
from helpers import agent_env, pretend_sarvam, run
from koodu import ai, config, i18n
from koodu.ai import spend
from koodu.features.demo import sample
from koodu.features.elder import visit


@pytest.fixture
def family(new_client):
    client = new_client()
    assert client.post("/api/demo/start").status_code == 200
    groups = client.get("/api/groups").json()
    return client, next(g["id"] for g in groups if g["name"] == "Namma Veedu")


def switch(monkeypatch, **changes):
    changed = dataclasses.replace(config.settings(), **changes)
    monkeypatch.setattr(config, "settings", lambda: changed)


@pytest.fixture
def voices(monkeypatch):
    """Sarvam is live, and everything it is asked is answered here."""

    async def speak(*_, **__):
        return ai.AiResult(None, "fallback")

    async def translate(text, src, dst, *_):
        return ai.AiResult(f"{src}>{dst} {text}", "sarvam")

    async def script(*_):
        return "செய்திகள்."

    async def no(*_):
        return ai.AiResult(False, "sarvam")

    monkeypatch.setattr(ai, "speak", speak)
    monkeypatch.setattr(ai, "translate", translate)
    monkeypatch.setattr(ai, "urgent", no)
    monkeypatch.setattr("koodu.features.elder.news.script", script)


def test_the_canned_call_has_subtitles(family):
    client, g = family
    call = client.post(f"/api/groups/{g}/elder/play").json()
    assert call["mode"] == "fake" and call["lang"] == "ta"
    under = call["subtitles"]
    assert under["lang"] == "en" and "Hello Kamala Paati" in under["first_message"]
    assert "shared a photo" in under["news"]
    assert "sample photo" not in under["news"] + call["news"]
    assert under["lines"]["ask_message"] == i18n.text("en", "elder.ask_message")


def test_no_subtitles_for_someone_who_reads_her_language(family):
    client, g = family
    client.patch("/api/me", json={"lang": "ta"})
    assert "subtitles" not in client.post(f"/api/groups/{g}/elder/play").json()


def test_a_real_family_gets_neither(make_user, make_group):
    user = make_user("Meena")
    group = make_group(user)
    path = f"/api/groups/{group['id']}/elder"
    who = {"name": "Ajji", "phone": "+91 55500 00001", "lang": "kn", "asked": True}
    assert user.client.post(path, json=who).status_code == 200
    assert "subtitles" not in user.client.post(f"{path}/play").json()


@pytest.mark.parametrize("site", ["phone", "web", "models", "fake"])
def test_live_sarvam_holds_the_call_whatever_the_site_does(family, voices, monkeypatch, site):
    client, g = family
    switch(monkeypatch, sarvam_mode="live", voice_mode=site)
    assert client.get(f"/api/groups/{g}/elder").json()["mode"] == "models"
    call = client.post(f"/api/groups/{g}/elder/play").json()
    assert call["mode"] == "models"
    assert call["subtitles"]["news"].startswith("ta>en")


def test_the_whole_call_with_ready_answers(family, voices, monkeypatch):
    client, g = family
    switch(monkeypatch, sarvam_mode="live", voice_mode="phone")
    call = client.post(f"/api/groups/{g}/elder/play").json()
    path = f"/api/elder-calls/{call['call_id']}/turn"
    line = client.post(path, data={"start": "true"}).json()
    said = []
    while line["listen"]:
        ready = line["answers"][0]
        said.append(ready["means"])
        line = client.post(path, data={"said": ready["text"]}).json()
    assert len(said) == 5 and "answers" not in line
    card = client.get(f"/api/groups/{g}/elder").json()
    assert card["wants_call"] is True and card["call_time"]["lang"] == "ta"
    items = client.get(f"/api/groups/{g}/snaps").json()["items"]
    assert any("சாப்பிட" in item.get("text", "") for item in items)


def test_an_empty_budget_gives_the_canned_call(family, voices, monkeypatch):
    client, g = family
    switch(monkeypatch, sarvam_mode="live", voice_mode="phone")
    run(
        "INSERT INTO ai_spend(id, feature, micro_inr, state, created_at)"
        " VALUES ('x', 'sandbox', ?, 'final', '2026-12-01T00:00:00Z')",
        (spend.CAPS["sandbox"] - 1) * spend.RUPEE,
    )
    assert client.post(f"/api/groups/{g}/elder/play").json()["mode"] == "fake"


def test_a_phone_site_never_dials_for_a_visitor(family, monkeypatch):
    client, g = family
    with pretend_sarvam() as sarvam:
        agent_env(monkeypatch, "phone")
        assert client.post(f"/api/groups/{g}/elder/play").json()["mode"] == "fake"
        assert not getattr(sarvam, "calls", [])


def test_the_call_can_be_played_again(family, make_user):
    client, g = family
    call = client.post(f"/api/groups/{g}/elder/play").json()
    said = {"connected": True, "consent_given": True, "heard_news": True, "message": ""}
    said |= {"message_confirmed": False, "wants_call": False, "stop": True, "duration_s": 9}
    said["message_lang"] = "ta"
    done = client.post(f"/api/elder-calls/{call['call_id']}/finish", json=said)
    assert done.status_code == 204
    assert client.post(f"/api/groups/{g}/elder/play").status_code == 409
    assert client.post("/api/demo/call-again").status_code == 204
    assert client.get(f"/api/groups/{g}/elder").json()["news_ready"] is True
    assert client.post(f"/api/groups/{g}/elder/play").json()["news"]
    assert make_user("Real").client.post("/api/demo/call-again").status_code == 404


def test_without_sarvam_a_translation_is_real_or_missing(family):
    client, g = family
    echoes = client.get(f"/api/memories?g={g}").json()
    others = [echo for echo in echoes if echo["lang"] != "en"]
    assert {echo["lang"] for echo in others} == {"ta", "hi"}
    for echo in others:
        read = client.get(f"/api/words/memory/{echo['id']}?lang=en").json()
        assert (read["source"], read["to"]) == ("fake", "en")
        assert read["text"].isascii() and "[en]" not in read["text"]
        read = client.get(f"/api/words/memory/{echo['id']}?lang=te").json()
        assert (read["source"], read["text"]) == ("fallback", read["original"])


def test_all_that_the_sample_grandmother_says_has_its_english():
    english = ai.samples()["in_english"]
    ready = visit.ANSWERS["ta"]
    for step in ("message", "time"):  # what the family can read afterwards
        assert {text: english[text] for text, _ in ready[step]} == dict(ready[step])
    assert english[sample.data()["elder_note"]["text"]]


def test_the_visitor_has_a_family_tree(family):
    client, g = family
    seen = client.get(f"/api/groups/{g}/map").json()
    kin = {one["name"]: one["mine"]["kin"] for one in seen["all"] + seen["quiet"] if one["user_id"]}
    assert kin["Appa Suresh"] == "father" and kin["Paati Lakshmi"] == "grandmother"
    assert [name for name, one in kin.items() if not one] == ["Meera"]


def test_a_visitor_is_told_whether_sarvam_is_on(family, make_user, monkeypatch):
    client, _ = family
    assert client.get("/api/demo/ai").json() == {"live": False}
    assert make_user("Real").client.get("/api/demo/ai").status_code == 404
    switch(monkeypatch, sarvam_mode="live")
    assert client.get("/api/demo/ai").json() == {"live": True}

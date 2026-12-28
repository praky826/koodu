"""Only a call that is recorded says that it is recorded."""

import dataclasses

import pytest
from koodu import config, i18n


@pytest.mark.parametrize(("mode", "ending"), [("models", "_here"), ("web", ""), ("fake", "")])
def test_which_greeting_a_call_gets(make_user, make_group, monkeypatch, mode, ending):
    user = make_user("Meena")
    group = make_group(user)
    path = f"/api/groups/{group['id']}/elder"
    who = {"name": "Ajji", "phone": "+91 55500 00001", "lang": "kn", "asked": True}
    assert user.client.post(path, json=who).status_code == 200
    changed = dataclasses.replace(config.settings(), voice_mode=mode)
    monkeypatch.setattr(config, "settings", lambda: changed)
    call = user.client.post(f"{path}/play").json()
    values = {"elder": "Ajji", "adder": "Meena"}
    assert call["mode"] == mode
    assert call["first_message"] == i18n.text("kn", f"elder.greet_consent{ending}", values)


@pytest.mark.parametrize(("lang", "word"), [("en", "record"), ("hi", "रिकॉर्ड"), ("kn", "ರೆಕಾರ್ಡ್")])
@pytest.mark.parametrize("kind", ["consent", "news"])
def test_the_recording_is_named_only_when_there_is_one(lang, word, kind):
    assert word in i18n.text(lang, f"elder.greet_{kind}")
    assert word not in i18n.text(lang, f"elder.greet_{kind}_here")


def test_a_wrong_number_says_so(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    body = {"name": "Ajji", "phone": "12345", "lang": "kn", "asked": True}
    answer = amma.client.post(f"/api/groups/{group['id']}/elder", json=body)
    assert answer.status_code == 400
    assert answer.json()["error"]["message_key"] == "errors.phone"

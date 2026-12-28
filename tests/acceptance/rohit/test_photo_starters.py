"""Something to ask a grandparent about a photo: true to it, made once, gone with it."""

import asyncio

import pytest
from conftest import settings_for
from family_help import a_family, share
from helpers import KEY, needs_live, pretend_sarvam, rows, run, use_env
from koodu import ai, config
from koodu.ai import family as model

QUESTION = "What did you like to grow at home?"


@pytest.fixture
def settings(tmp_path, monkeypatch, request):
    """Sarvam pretended for every test here but those marked `sample`."""
    if request.node.get_closest_marker("sample"):
        return settings_for(tmp_path / "data")
    env = use_env(monkeypatch, SARVAM_MODE="live", SARVAM_API_KEY=KEY)
    return settings_for(tmp_path / "data", **env)


@pytest.fixture
def sarvam():
    with pretend_sarvam() as fake:
        fake.text = QUESTION
        yield fake


@pytest.fixture
def home(make_user, make_group, fake_clock):
    return a_family(make_user, make_group, fake_clock)


def ask(who, group, moment):
    return who.client.post(f"/api/groups/{group['id']}/elder/starters/{moment}")


def chats(sarvam, model_id):
    return [b for b in sarvam.at("/v2/chat/completions") if b["model"] == model_id]


def makers(sarvam):
    """The requests that write questions. Telling the exams story asked the model as well."""
    named = [b["response_format"]["json_schema"]["name"] for b in chats(sarvam, ai.CHAT_MODEL)]
    return [name for name in named if name == "starters"]


def spent() -> int:
    return rows("SELECT COALESCE(SUM(micro_inr), 0) AS n FROM ai_spend")[0]["n"]


def test_a_photo_without_words_is_looked_at_once(sarvam, home):
    needs_live(home.meera.client)
    silent = share(home.arjun, home.group)
    found = ask(home.meera, home.group, silent).json()
    assert found["text"] == QUESTION and found["source"] == "sarvam"
    assert len(chats(sarvam, ai.VISION_MODEL)) == 1
    [kept] = rows("SELECT * FROM moment_shows WHERE moment_id = ?", silent)
    assert kept["description"] == QUESTION  # whatever the pretend model said it saw


def test_the_news_describes_a_photo_that_has_no_words(sarvam, home):
    silent = share(home.arjun, home.group)
    path = f"/api/groups/{home.group['id']}/elder/play"
    assert home.meera.client.post(path).status_code == 200
    assert len(chats(sarvam, ai.VISION_MODEL)) >= 1
    assert rows("SELECT 1 FROM moment_shows WHERE moment_id = ?", silent)


def test_the_caption_is_kept_and_is_what_the_question_is_made_from(sarvam, home):
    ask(home.meera, home.group, home.garden)
    asked = chats(sarvam, ai.CHAT_MODEL)[-1]["messages"][1]["content"]
    assert "Tomatoes from the balcony" in asked and '"name": "Ananya"' in asked
    card = home.meera.client.get(f"/api/moments/{home.garden}").json()
    assert card["caption"] == "Tomatoes from the balcony"  # as it was written


def test_a_question_that_does_not_pass_the_check_is_not_asked(sarvam, home):
    sarvam.yes = 0.2
    found = ask(home.meera, home.group, home.garden).json()
    assert found["source"] == "fallback"
    assert found["text"] == "Would you like to tell me about this photograph?"


@pytest.mark.parametrize(
    "made_up",
    [
        "Is that Meera in the garden?",  # a family member the photo does not name
        "Are you proud of your granddaughter?",  # nobody told Koodu how they are related
        "Lovely tomatoes.",  # not a question
        "See https://bad.example?",
        "What " + "a very " * 40 + "long question?",
    ],
)
def test_nobody_is_recognised_and_nothing_made_up(sarvam, home, made_up):
    sarvam.text = made_up
    found = ask(home.meera, home.group, home.garden).json()
    assert found["source"] == "fallback" and found["id"] == ""


def test_a_name_the_caption_gives_may_be_used(sarvam, home):
    sarvam.text = "What would you say to Meera about her drawing?"
    named = share(home.arjun, home.group, caption="Meera drew this")
    assert ask(home.meera, home.group, named).json()["text"] == sarvam.text


@pytest.mark.sample
def test_unsafe_words_and_unsafe_pictures_make_no_question(home, monkeypatch):
    unsafe = share(home.arjun, home.group, caption="UNSAFE joke")
    assert ask(home.meera, home.group, unsafe).json()["source"] == "fallback"

    async def shows(*_):
        return ai.AiResult("UNSAFE scene", "fake")

    monkeypatch.setattr(ai, "describe", shows)
    silent = share(home.arjun, home.group)
    assert ask(home.meera, home.group, silent).json()["source"] == "fallback"


def test_a_missing_picture_still_gets_a_question(sarvam, home):
    silent = share(home.arjun, home.group)
    [row] = rows("SELECT file FROM moment WHERE id = ?", silent)
    (config.settings().data / row["file"]).unlink()
    found = ask(home.meera, home.group, silent)
    assert found.status_code == 200 and found.json()["source"] == "fallback"
    assert chats(sarvam, ai.VISION_MODEL) == []


@pytest.mark.parametrize("fail", [500, 402, "timeout", "bad_json"])
def test_a_failing_model_gives_the_plain_question(sarvam, home, fail, monkeypatch):
    monkeypatch.setattr(ai.spend, "_stopped_at", None)
    sarvam.fail = fail
    found = ask(home.meera, home.group, home.garden)
    assert found.status_code == 200 and found.json()["source"] == "fallback"
    monkeypatch.setattr(ai.spend, "_stopped_at", None)


def test_asking_again_costs_nothing(sarvam, home):
    first = ask(home.meera, home.group, home.garden).json()
    paid, sent = spent(), len(sarvam.requests)
    for who in (home.meera, home.arjun, home.ananya) * 3:
        again = ask(who, home.group, home.garden).json()
        assert (again["id"], again["text"], again["source"]) == (first["id"], QUESTION, "cache")
    assert spent() == paid and len(sarvam.requests) == sent


def test_a_failure_is_not_paid_for_again_the_same_day(sarvam, home, fake_clock):
    sarvam.yes = 0.2
    ask(home.meera, home.group, home.garden)
    sent = len(sarvam.requests)
    sarvam.yes = 0.98
    assert ask(home.meera, home.group, home.garden).json()["source"] == "fallback"
    assert len(sarvam.requests) == sent
    fake_clock.advance(days=1, seconds=5)
    assert ask(home.meera, home.group, home.garden).json()["text"] == QUESTION


def test_two_screens_at_once_share_one_try(sarvam, home):
    from koodu.features.elder import starters

    async def both():
        one = starters.for_photo(home.group["id"], home.garden, "en", ai.Ctx("elder"))
        two = starters.for_photo(home.group["id"], home.garden, "en", ai.Ctx("elder"))
        return await asyncio.gather(one, two)

    first, second = asyncio.run(both())
    assert first.id == second.id and len(makers(sarvam)) == 1


def test_the_spending_limit_holds(sarvam, home, monkeypatch):
    monkeypatch.setitem(ai.spend.CAPS, "starter", 0)
    assert ask(home.meera, home.group, home.garden).json()["source"] == "fallback"
    assert makers(sarvam) == []
    assert not rows("SELECT 1 FROM ai_spend WHERE feature = 'starter'")


def test_new_words_make_a_new_question(sarvam, home):
    ask(home.meera, home.group, home.garden)
    run("UPDATE moment SET caption = 'Chillies this time' WHERE id = ?", home.garden)
    sarvam.text = "Do you like your food hot?"
    assert ask(home.meera, home.group, home.garden).json()["text"] == sarvam.text
    assert len(rows("SELECT * FROM talk_starter WHERE moment_id = ?", home.garden)) == 1


def test_only_the_family_may_ask_and_it_goes_with_the_photo(sarvam, home, make_user, make_group):
    found = ask(home.meera, home.group, home.garden).json()
    stranger = make_user("Stranger")
    theirs = make_group(stranger, "Theirs", members=[home.meera])
    assert ask(stranger, home.group, home.garden).status_code == 404
    assert ask(home.meera, theirs, home.garden).status_code == 404
    words = f"/api/words/starter/{found['id']}?lang=en"
    assert home.arjun.client.get(words).status_code == 200
    assert stranger.client.get(words).status_code == 404
    assert home.arjun.client.post("/api/blocks", json={"user_id": home.ananya.id}).is_success
    assert ask(home.arjun, home.group, home.garden).status_code == 404
    assert home.arjun.client.get(words).status_code == 404
    assert home.ananya.client.delete(f"/api/moments/{home.garden}").is_success
    assert ask(home.meera, home.group, home.garden).status_code == 404
    assert not rows("SELECT 1 FROM talk_starter") and not rows("SELECT 1 FROM moment_shows")


def test_a_language_without_a_check_is_checked_in_english_first(sarvam, home):
    run("UPDATE elder SET lang = 'as'")
    found = ask(home.meera, home.group, home.garden).json()
    assert found["lang"] == "as" and found["text"] == f"<as-IN> {QUESTION}"
    paths = [r.url.path for r in sarvam.requests]
    assert paths.index("/translate") > max(i for i, p in enumerate(paths) if "systemone" in p)


@pytest.mark.sample
def test_the_call_asks_about_another_photo_next_time(home):
    path = f"/api/groups/{home.group['id']}/elder/play"
    first, second = (home.meera.client.post(path).json() for _ in range(2))
    assert first["starter"].startswith("I have a question about Ananya's photo.")
    assert second["starter"].startswith("I have a question about Arjun's photo.")
    assert first["news"] == second["news"] and first["starter"] not in first["news"]


def test_what_is_known_is_all_the_model_is_given(sarvam, home):
    """No number, no account, nothing of who looked or how the call went."""
    ask(home.meera, home.group, home.garden)
    for word in ("55500", home.ananya.handle, home.ananya.id, "Meera"):
        assert word not in sarvam.raw


def test_the_model_can_only_name_a_tool_that_reads(sarvam, home):
    found = asyncio.run(model.plan("Who?", ["Ananya"], {}, "en", ai.Ctx("agent"))).value
    assert found["tool"] in model.TOOLS and found["person"] == "Ananya"
    asked = chats(sarvam, ai.CHAT_MODEL)[-1]["response_format"]["json_schema"]["schema"]
    assert asked["properties"]["tool"]["enum"] == list(model.TOOLS)
    for word in ("send", "delete", "stop", "sql", "callback"):
        assert not any(word in tool for tool in model.TOOLS)


def test_an_answer_that_does_not_pass_is_not_said(sarvam, home):
    facts = [{"who": "Ananya", "kind": "photo", "words": "Tomatoes"}]
    asks = lambda: asyncio.run(model.answer("What?", facts, "en", ai.Ctx("agent")))  # noqa: E731
    sarvam.text = "Ananya grew tomatoes."
    assert asks().value == {"text": "Ananya grew tomatoes.", "used": [0]}
    sarvam.text = "Your granddaughter grew tomatoes."
    assert asks().value is None
    sarvam.text, sarvam.yes = "Ananya won a prize.", 0.1
    assert asks().value is None

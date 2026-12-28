"""`VOICE_MODE=models`: the call follows its order, and sends only what was agreed."""

import asyncio

import pytest
from koodu import ai
from koodu.features.elder import talk, transcript

LINES = {
    key: key
    for key in (
        *("consent_no", "ask_message", "ask_call", "ask_time", "sent", "not_sent", "bye", "urgent"),
        *("who", "who_consent", "who_news", "ask_stop", "later"),
    )
} | {"read_back": "send {message}?"}


@pytest.fixture(autouse=True)
def no_model(monkeypatch):
    """Whatever mode an earlier test left behind, nothing here asks Sarvam."""
    monkeypatch.setattr(ai, "_live", lambda: False)


def run(kind: str, *answers: str) -> tuple[talk.Talk, list[str], bool]:
    held = talk.Talk("en", kind, "hello", "NEWS", LINES)
    said = [talk.line_to_start(held)[0]]
    listen = True
    for answer in answers:
        assert listen, f"the call ended before {answer!r}"
        line, listen = asyncio.run(talk.answer(held, answer, ai.Ctx("agent")))
        said.append(line)
    return held, said, listen


def test_the_whole_call():
    held, said, listen = run(
        "news", "yes", "Eat properly.", "yes send it", "yes", "Sunday after seven"
    )
    assert said == [
        "hello",
        "NEWS ask_message",
        "send Eat properly?",
        "sent ask_call",
        "ask_time",
        "sent bye",
    ]
    out = held.outcome()
    assert not listen
    assert (out.heard_news, out.message, out.wants_call, out.call_time) == (
        True,
        "Eat properly",
        True,
        "Sunday after seven",
    )


@pytest.mark.parametrize("reply", ["no", "maybe", ""])
def test_a_message_goes_only_after_a_clear_yes(reply):
    answers = ["yes", "Eat properly", reply] + ([] if reply == "no" else [reply])
    held, _, _ = run("news", *answers)
    assert held.outcome().message == ""


def test_no_message_and_no_call():
    held, said, listen = run("news", "yes", "no", "no")
    assert said[-2:] == ["ask_call", "bye"] and not listen
    assert not held.outcome().wants_call


def test_a_first_call_that_is_not_agreed_to():
    held, said, listen = run("consent", "no")
    assert said[-1] == "consent_no" and not listen
    assert held.outcome().connected and not held.outcome().consent_given


def test_two_unclear_answers_are_neither_a_yes_nor_a_no():
    held, said, listen = run("consent", "the weather is nice", "my knee is better")
    assert said[-1] == "later bye" and not listen
    assert held.unclear and not held.outcome().consent_given


@pytest.mark.parametrize("asked", ["Who is this?", "Which company?", "நீங்கள் யார்?"])
def test_who_is_this_gets_an_answer(asked):
    held, said, listen = run("consent", asked, asked, "yes")
    assert said[1] == said[2] == "who who_consent" and listen
    assert said[3] == "NEWS ask_message" and held.consent


def test_asking_who_in_the_middle_keeps_the_question():
    held, said, _ = run("news", "yes", "who is this", "Eat properly", "yes")
    assert said[2] == "who ask_message" and held.message == "Eat properly" and held.confirmed


def test_say_it_again_is_not_a_message():
    held, said, _ = run("news", "yes", "Say it again please", "louder please")
    assert said[1] == said[2] == said[3] and held.message == "" and held.loud


def test_questions_back_come_to_an_end():
    _, said, listen = run("consent", *["who is this"] * 6)
    assert said[-1] == "later bye" and not listen


def test_not_at_night_is_not_never():
    words = "Don't call me at night, call in the morning"
    held, said, listen = run("news", words, "no", "yes")
    assert said[1:] == ["ask_stop", "who_news", "NEWS ask_message"] and listen
    assert not held.outcome().stop
    held, said, listen = run("news", words, "yes")
    assert said[-1] == "consent_no" and held.outcome().stop and not listen
    # For a first call it is no yes either: the question is asked again.
    held, said, _ = run("consent", words, "no")
    assert said[-1] == "who_consent" and not held.consent


@pytest.mark.parametrize("yes", ["No problem", "Don't worry", "tell me", "go ahead"])
def test_a_yes_in_other_words(yes):
    held, said, _ = run("consent", yes)
    assert held.consent and said[-1] == "NEWS ask_message"


def test_no_need_is_not_a_wish_to_be_phoned():
    held, said, _ = run("news", "yes", "no", "don't worry")
    assert not held.outcome().wants_call and said[-1] == "bye"


def test_ask_him_to_call_me_is_heard_inside_a_message():
    held, said, _ = run("news", "yes", "Tell Arjun to call me", "yes", "after seven")
    out = held.outcome()
    assert said[-2] == "sent ask_time"
    assert (out.message, out.wants_call, out.call_time) == (
        "Tell Arjun to call me",
        True,
        "after seven",
    )


@pytest.mark.parametrize(
    ("lang", "word"), [("kn", "ಹೇಳು"), ("kn", "ಕಳಿಸು"), ("ta", "சொல்லுங்க"), ("hi", "बताओ")]
)
def test_go_on_is_a_yes(lang, word):
    assert transcript.is_yes(lang, word)


def test_silence_is_not_a_refusal():
    held, _, listen = run("consent", "", "")
    assert not listen and not held.outcome().connected


def test_stop_calling_and_feeling_unwell():
    held, said, _ = run("news", "yes", "stop calling me")
    assert said[-1] == "consent_no" and held.outcome().stop
    held, said, listen = run("news", "yes", "I am UNWELL")
    assert said[-1] == "urgent" and not listen and held.outcome().message == ""
    assert held.outcome().wants_call  # so that the family rings


@pytest.fixture
def meaning(monkeypatch):
    """What Prism would say, for words that no list holds: {the answer: what it meant}."""
    known = {}

    async def understand(asked, answer, ctx):
        meant = known.get(answer, "")
        call_me = meant == "yes, call"
        value = {"meant": meant.split(",")[0], "unwell": False, "call_me": call_me}
        return ai.AiResult(value, "sarvam")

    monkeypatch.setattr(ai, "understand", understand)
    return known


def test_a_refusal_in_everyday_words_is_a_refusal(meaning):
    meaning["leave it, amma"] = "no"
    held, said, _ = run("news", "yes", "Eat properly", "leave it, amma")
    assert said[-1] == "not_sent ask_call"
    assert held.outcome().message == ""


def test_yes_to_a_call_is_not_yes_to_sending(meaning):
    meaning["yes, tell Meena to call"] = "yes, call"
    held, said, _ = run("news", "yes", "Eat properly", "yes, tell Meena to call")
    assert said[-1] == "send Eat properly?"  # asked again, about the message alone
    held, _, _ = run("news", "yes", "Eat properly", "yes, tell Meena to call", "yes")
    assert held.outcome().message == "Eat properly" and held.outcome().wants_call


def test_who_and_louder_in_words_no_list_holds(meaning):
    meaning |= {"you won't ask for money?": "who", "my ears, child": "louder"}
    held, said, _ = run("news", "you won't ask for money?", "my ears, child", "yes")
    assert said[1:] == ["who who_news", "hello", "NEWS ask_message"] and held.loud


def test_a_long_no_may_be_a_message(meaning):
    meaning |= {"no no tell her not to worry": "no", "nothing much, all fine": "no"}
    _, said, _ = run("news", "yes", "no no tell her not to worry")
    assert said[-1] == "send no no tell her not to worry?"
    _, said, _ = run("news", "yes", "nothing much, all fine")
    assert said[-1] == "ask_call"


def test_saying_when_is_a_yes_to_a_call(meaning):
    meaning["after dinner"] = "time"
    held, said, listen = run("news", "yes", "no", "after dinner")
    assert said[-1] == "sent bye" and not listen
    assert held.outcome().wants_call and held.outcome().call_time == "after dinner"

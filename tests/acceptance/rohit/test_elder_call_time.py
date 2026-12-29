"""The grandparent is asked whether to be phoned, and when; their words are kept."""

import pytest
from koodu import i18n
from koodu.features.elder import transcript

LINES = ("ask_message", "ask_call", "ask_time", "read_back", "consent_no", "bye")


def line(key: str, lang: str = "en") -> str:
    return i18n.text(lang, f"elder.{key}")


def talk(*answers: tuple[str, str], lang: str = "en", kind: str = "news"):
    """(key of the line the agent said, what the person answered)."""
    turns = []
    for key, answer in answers:
        turns += [("bot", line(key, lang)), ("user", answer)]
    return transcript.read(turns, lang, kind)


@pytest.mark.parametrize("lang", ["en", "hi", "kn"])
def test_no_line_is_taken_for_another(lang):
    for one in LINES:
        for other in LINES:
            if one != other:
                assert not transcript._like(line(one, lang), line(other, lang)), (one, other)


@pytest.mark.parametrize(
    ("lang", "yes", "when"),
    [("en", "yes", "after seven"), ("hi", "हाँ", "शाम को"), ("kn", "ಹೌದು", "ಸಂಜೆ")],
)
def test_a_yes_and_a_time_are_kept_as_said(lang, yes, when):
    heard = talk(("ask_call", yes), ("ask_time", when), lang=lang)
    assert heard.wants_call and heard.call_time == when


def test_a_no_asks_for_nothing():
    heard = talk(("ask_message", "no"), ("ask_call", "no, not now"))
    assert not heard.wants_call and heard.call_time == "" and heard.message == ""


def test_a_time_is_not_sent_as_a_message():
    turns = [("bot", line("ask_call")), ("user", "yes"), ("bot", line("ask_time"))]
    turns += [("user", "tomorrow morning"), ("bot", "Tomorrow morning, I will tell them.")]
    turns += [("user", "ok")]
    heard = transcript.read(turns, "en", "news")
    assert heard.call_time == "tomorrow morning" and heard.message == ""


@pytest.fixture
def family(make_user, make_group):
    amma, appa, other = (make_user(n) for n in ("Amma", "Appa", "Other"))
    group = make_group(amma, members=[appa])
    make_group(other)
    body = {"name": "Ajji", "phone": "+915550000001", "lang": "kn", "asked": True}
    assert amma.client.post(f"/api/groups/{group['id']}/elder", json=body).status_code == 200
    return amma, appa, other, group


def play(member, group) -> dict:
    return member.client.post(f"/api/groups/{group['id']}/elder/play").json()


def finish(member, group, call, **said):
    body = {
        "connected": True,
        "consent_given": True,
        "heard_news": True,
        "message": "",
        "message_confirmed": False,
        "wants_call": True,
        "stop": False,
        "duration_s": 40,
        "message_lang": "en",
    } | said
    finished = member.client.post(f"/api/elder-calls/{call['call_id']}/finish", json=body)
    assert finished.status_code == 204, finished.text
    return member.client.get(f"/api/groups/{group['id']}/elder").json()


def test_the_family_sees_the_time_and_others_do_not(family):
    amma, appa, other, group = family
    call = play(amma, group)
    card = finish(amma, group, call, call_time="after seven")
    assert call["lines"]["ask_call"] and call["lines"]["ask_time"]
    assert card["call_time"] == {"text": "after seven", "lang": "en"}
    path = f"/api/words/call_time/{group['id']}?lang=en"
    assert appa.client.get(path).json()["original"] == "after seven"
    assert other.client.get(path).status_code == 404


def test_a_later_request_without_a_time_drops_the_old_one(family):
    amma, _, _, group = family
    first, second = play(amma, group), play(amma, group)  # both before there is an answer
    finish(amma, group, first, call_time="after seven")
    card = finish(amma, group, second)
    assert card["wants_call"] and "call_time" not in card


@pytest.mark.parametrize(
    ("turns", "given", "refused"),
    [
        ([("user", "Hello?")], False, False),  # hung up early
        ([("user", "Who is this?"), ("bot", "Koodu."), ("user", "No.")], False, True),
        ([("user", "Not for me, dear, thanks"), ("bot", line("consent_no"))], False, True),
        ([("user", "Yes")], True, False),
    ],
)
def test_a_web_call_cut_short_is_not_a_no(turns, given, refused):
    out = transcript.read(turns, "en", "consent")
    assert (out.consent_given, out.consent_refused) == (given, refused)

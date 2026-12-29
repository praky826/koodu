"""`VOICE_MODE=models`: the call follows its order, and sends only what was agreed."""

import asyncio
import base64
import io
import wave

import pytest
from koodu import ai
from koodu.features.elder import news, talk

LINES = {
    key: key
    for key in ("consent_no", "ask_message", "ask_call", "ask_time", "sent", "bye", "urgent")
} | {"read_back": "send {message}?"}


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


@pytest.mark.parametrize(
    ("answers", "refused"),
    [
        (["no"], True),
        (["what?", "I do not want these news calls at all"], True),
        (["what?", "what?"], False),
        (["what?"], False),  # hung up after the question was repeated
    ],
)
def test_only_a_real_no_on_the_first_call_is_a_refusal(answers, refused):
    held, said, listen = run("consent", *answers)
    out = held.outcome()
    assert out.connected and not out.consent_given and out.consent_refused == refused
    assert ("consent_no" in said) == refused
    assert listen == (len(answers) == 1 and not refused)


def test_silence_is_not_a_refusal():
    held, _, listen = run("consent", "", "")
    assert not listen and not held.outcome().connected


def test_stop_calling_and_feeling_unwell():
    held, said, _ = run("news", "yes", "stop calling me")
    assert said[-1] == "consent_no" and held.outcome().stop
    held, said, listen = run("news", "yes", "I am UNWELL")
    assert said[-1] == "urgent" and not listen and held.outcome().message == ""


def _tone(frames: int) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as clip:
        clip.setparams((1, 2, 8000, 0, "NONE", ""))
        clip.writeframes(b"\x01\x01" * frames)
    return out.getvalue()


def test_the_news_ends_and_pauses_before_the_question(monkeypatch):
    spoken = []

    async def speak(text, *_, **__):
        spoken.append(text)
        return ai.AiResult(_tone(8000), "sarvam")

    monkeypatch.setattr(ai, "speak", speak)
    held = talk.Talk("en", "news", "hello", "NEWS", LINES)
    talk.line_to_start(held)
    line, _ = asyncio.run(talk.answer(held, "yes", ai.Ctx("agent")))
    sound = base64.b64decode(asyncio.run(talk.voice(held, line, ai.Ctx("agent"))))
    assert spoken == ["NEWS", "ask_message"]
    with wave.open(io.BytesIO(sound)) as clip:
        frames = clip.readframes(clip.getnframes())
    pause = int(8000 * talk.PAUSE_S) * 2
    assert frames == b"\x01\x01" * 8000 + bytes(pause) + b"\x01\x01" * 8000


def test_the_news_says_that_it_is_over():
    found = news.Found(
        upto=1,
        photos=[{"id": "1", "name": "Amma", "caption": "Dosa", "description": "", "file": ""}],
    )
    told = asyncio.run(news.script(found, "en", ai.Ctx("elder")))
    assert told.endswith("Dosa. That is all the family's news for now.")
    assert asyncio.run(news.script(news.Found(upto=1, photos=[]), "en", ai.Ctx("elder"))) == ""

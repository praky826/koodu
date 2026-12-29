"""`models` mode: the call is held by Koodu itself, one turn at a time, with no voice agent.

Bulbul says a line, Saaras writes down the answer, and the next line follows a fixed order:
greeting, news, their message, whether to phone them and when, goodbye. A yes or no comes
from the word lists first and from Prism when they do not settle it. It errs as the agent
does: a message is sent only after a clear yes.

What was said lives in memory only until the call ends (one server process), and no line
with a person's words in it is cached.
"""

from __future__ import annotations

import asyncio
import base64
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from koodu import ai, clock, config
from koodu.errors import ApiError
from koodu.features.elder import transcript
from koodu.features.elder.outcome import MESSAGE_MAX, TIME_MAX, Outcome, apply_outcome

FORGOTTEN_AFTER = timedelta(minutes=10)
PAUSE_S = 1.5  # between the end of the news and the question after it


@dataclass
class Talk:
    lang: str
    kind: str
    first: str  # the greeting
    news: str
    lines: dict[str, str]
    at: datetime = field(default_factory=clock.real_now)
    step: str = "greet"
    said: str = ""  # the line being answered
    again: bool = False  # the question has been asked twice
    connected: bool = False
    consent: bool = False
    refused: bool = False
    heard: bool = False
    message: str = ""
    confirmed: bool = False
    wants_call: bool = False
    call_time: str = ""
    stop: bool = False

    def outcome(self) -> Outcome:
        return Outcome(
            connected=self.connected,
            consent_given=self.consent,
            consent_refused=self.refused,
            heard_news=self.heard,
            message=self.message if self.confirmed else "",
            message_confirmed=self.confirmed,
            wants_call=self.wants_call,
            call_time=self.call_time,
            stop=self.stop,
            message_lang=self.lang,
        )


_talks: dict[str, Talk] = {}


def begin(call_id: str, talk: Talk) -> None:
    old = clock.real_now() - FORGOTTEN_AFTER
    for id in [id for id, other in _talks.items() if other.at < old]:
        del _talks[id]
    _talks[call_id] = talk


def get(call_id: str) -> Talk:
    talk = _talks.get(call_id)
    if talk is None:
        raise ApiError(404)
    return talk


def end(call_id: str) -> None:
    """Record how it went and forget what was said. Safe to call twice."""
    talk = _talks.pop(call_id, None)
    apply_outcome(call_id, talk.outcome() if talk else Outcome())


async def _yes(talk: Talk, answer: str, ctx: ai.Ctx) -> bool | None:
    """True, False, or None when it cannot be told."""
    if transcript.is_yes(talk.lang, answer):
        return True
    if transcript.is_short_no(talk.lang, answer):
        return False
    return True if (await ai.said_yes(talk.said, answer, ctx)).value else None


def _line(talk: Talk, step: str, *parts: str) -> tuple[str, bool]:
    talk.step, talk.again = step, False
    talk.said = " ".join(part for part in parts if part)
    return talk.said, True


def _bye(talk: Talk, *parts: str) -> tuple[str, bool]:
    text, _ = _line(talk, "done", *parts, talk.lines["bye"])
    return text, False


def _repeat(talk: Talk) -> tuple[str, bool]:
    talk.again = True
    return talk.said, True


async def answer(talk: Talk, heard: str, ctx: ai.Ctx) -> tuple[str, bool]:
    """(what to say next, whether to listen after it). `heard` is empty for silence."""
    said = " ".join(heard.split())
    if not said:
        if not talk.again:
            return _repeat(talk)
        if talk.step == "greet":
            return _bye(talk)
    else:
        talk.connected = True
        if transcript.asks_to_stop(said):
            talk.stop = True
            text, _ = _line(talk, "done", talk.lines["consent_no"])
            return text, False
        if (await ai.urgent(said, ctx)).value:
            text, _ = _line(talk, "done", talk.lines["urgent"])
            return text, False

    lines = talk.lines
    if talk.step == "greet":
        yes = await _yes(talk, said, ctx)
        if yes is None and not talk.again:
            return _repeat(talk)
        if not yes:
            # Asked twice, a longer answer with a no in it is a no too.
            if talk.kind == "consent" and (yes is False or transcript.is_no(talk.lang, said)):
                talk.refused = True
                text, _ = _line(talk, "done", lines["consent_no"])
                return text, False
            return _bye(talk)
        talk.consent = True
        return _line(talk, "message", talk.news, lines["ask_message"])
    # They answered after the news was read, so they have heard it.
    talk.heard = True
    talk.consent = True
    if talk.step == "message":
        if not said or transcript.is_short_no(talk.lang, said):
            return _line(talk, "call", lines["ask_call"])
        talk.message = said[:MESSAGE_MAX].rstrip(" .।")
        return _line(talk, "confirm", lines["read_back"].replace("{message}", talk.message))
    if talk.step == "confirm":
        yes = bool(said) and await _yes(talk, said, ctx)
        if yes is None and not talk.again:
            return _repeat(talk)
        talk.confirmed = bool(yes)
        return _line(talk, "call", lines["sent"] if yes else "", lines["ask_call"])
    if talk.step == "call":
        yes = transcript.asks_for_a_call(said) or (bool(said) and await _yes(talk, said, ctx))
        if yes is None and not talk.again:
            return _repeat(talk)
        if not yes:
            return _bye(talk)
        talk.wants_call = True
        return _line(talk, "time", lines["ask_time"])
    if talk.step == "time":
        if said and not transcript.is_short_no(talk.lang, said):
            talk.call_time = said[:TIME_MAX]
        return _bye(talk, lines["sent"])
    raise ApiError(409)


def line_to_start(talk: Talk) -> tuple[str, bool]:
    return _line(talk, "greet", talk.first)


async def voice(talk: Talk, text: str, ctx: ai.Ctx) -> str | None:
    """The line as audio, base64 WAV. None when there is no voice; the browser may speak."""
    # Only fixed lines are kept on disk. The others carry names or people's words.
    ask = talk.lines["ask_message"]
    fixed = (ask, talk.lines["ask_call"], talk.lines["ask_time"])

    async def speak(part: str) -> bytes | None:
        found = (await ai.speak(part, talk.lang, "agent", ctx, keep=part in fixed)).value
        return (config.settings().data / found).read_bytes() if isinstance(found, str) else found

    # The news ends, then there is a pause, and only then the question.
    after_news = talk.news and text == f"{talk.news} {ask}"
    clips = await asyncio.gather(*map(speak, (talk.news, ask) if after_news else (text,)))
    if not all(clips):
        return None
    return base64.b64encode(ai.join_wavs(clips, PAUSE_S)).decode()

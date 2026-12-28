"""`models` mode: the call is held by Koodu itself, one turn at a time, with no voice agent.

Bulbul says a line, Saaras writes down the answer, and the next line follows a fixed order:
greeting, news, their message, whether to phone them and when, goodbye. What they meant comes
from the word lists and, in one question, from Prism, which knows everyday speech in every
language of the call. It errs as the agent does: a message is sent only after a clear yes to
sending it, a no is a no, and "yes, and tell Meena to call" is asked again.

An older person on the phone also asks things back. "Who is this?" is answered, "again" and
"louder" repeat the line (slower and louder), and "don't call me at night" is asked about
before any call is stopped. Two unclear answers to the first question are not a no: the call
says goodbye kindly, and the family's plan stays as it was.

They also ask about the family: "who sent that photo?", "what else did she share?". From any
step such a question is answered by `agent.py`, which can only read, and then they are listened
to again; the question that was open is asked again once they have no more of their own. Before
someone has agreed to the calls nothing about the family is told. With the family's graph at
hand, asking for a call is read back too ("Shall I ask Ananya to phone you?") and only a yes
passes it on.

What was said lives in memory only until the call ends (one server process), and no line
with a person's words in it is cached. The one sound that is kept is their message, and only
after they were asked "shall I send this in your own voice?" and said yes.
"""

from __future__ import annotations

import asyncio
import base64
from collections.abc import Callable
from dataclasses import dataclass, field, replace
from datetime import datetime, timedelta

from koodu import ai, clock, config, i18n, media
from koodu.errors import ApiError
from koodu.features.elder import agent, transcript
from koodu.features.elder.family_graph import FamilyGraph
from koodu.features.elder.outcome import MESSAGE_MAX, TIME_MAX, Outcome, apply_outcome

FORGOTTEN_AFTER = timedelta(minutes=10)
NOTHING = 5  # words: a refusal to leave a message; anything longer may be one
SHORT_NO = 3  # words: "no", "no nothing". A longer answer with "not" in it is a message.
ASIDES = 4  # questions back that are answered in one call, so it always ends
QUESTIONS = 12  # about the family, in one call
ONLY_A_CALL = 10  # words: "ask Arjun to call me after seven". Longer is a message as well.
PACE, SLOWER = 0.92, 0.8  # Bulbul's own speed is 1.0
LOUD, LOUDER = 1.0, 1.7


@dataclass
class Talk:
    lang: str
    kind: str
    first: str  # the greeting
    news: str
    lines: dict[str, str]
    names: list[str] = field(default_factory=list)  # helps Saaras hear the family's names
    at: datetime = field(default_factory=clock.real_now)
    step: str = "greet"
    said: str = ""  # the line being answered
    again: bool = False  # the question has been asked twice
    connected: bool = False
    consent: bool = False
    heard: bool = False
    message: str = ""
    clip: bytes = b""  # the sound of the message, until the call ends
    confirmed: bool = False
    wants_call: bool = False
    call_time: str = ""
    stop: bool = False
    unclear: bool = False  # the first question was never answered: not a yes, not a no
    asides: int = 0
    loud: bool = False  # they asked for it louder or slower, for the rest of the call
    back: str = ""  # the step to go back to after "shall I stop?", and its question
    asked: str = ""
    # The family's graph, read again for each question. Without it nothing is looked up.
    family: Callable[[], FamilyGraph] | None = None
    focus: agent.Focus = field(default_factory=agent.Focus)
    questions: int = 0
    pending: str = ""  # the question to come back to, while they are asking their own
    starter: str = ""  # what to ask them about a photo, in place of "anything to tell them?"
    call_asked: bool = False  # they spoke of a call, and it has not been read back yet
    call_who: str = ""  # whom they asked for: a user id
    returns: tuple[str, str] = ("", "")  # the step the call was asked for in, and its question
    reads: str = ""  # the language of whoever holds the phone
    under: str = ""  # the last line in that language, when it is not one of `lines`
    # Lines whose sound is being made before it is needed: text -> the work.
    ready: dict[str, asyncio.Task] = field(default_factory=dict)

    def outcome(self) -> Outcome:
        return Outcome(
            connected=self.connected,
            consent_given=self.consent,
            heard_news=self.heard,
            message=self.message if self.confirmed else "",
            message_confirmed=self.confirmed,
            wants_call=self.wants_call,
            call_time=self.call_time,
            call_who=self.call_who if self.wants_call else "",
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
    outcome = talk.outcome() if talk else Outcome()
    if outcome.message and talk.clip:
        outcome = replace(outcome, voice_file=media.keep(talk.clip, "wav"))
    apply_outcome(call_id, outcome, consent_known=not (talk and talk.unclear))


def _short_no(lang: str, text: str) -> bool:
    return len(transcript.words(text)) <= SHORT_NO and transcript.is_no(lang, text)


def _yes(talk: Talk, answer: str, meant: str) -> bool | None:
    """True, False, or None when it cannot be told. `meant` is empty without a model."""
    if transcript.is_all_right(answer) and talk.step != "call":
        return True if talk.step == "greet" else None
    if _short_no(talk.lang, answer) or meant == "no":
        return False
    if transcript.is_yes(talk.lang, answer) and meant in ("", "yes", "unclear"):
        return True
    return True if meant == "yes" else None


def _nothing_to_say(talk: Talk, said: str, meant: str) -> bool:
    """ "No, nothing" but not "no no, tell her not to worry about me"."""
    if _short_no(talk.lang, said):
        return True
    return meant == "no" and len(transcript.words(said)) <= NOTHING


def _line(talk: Talk, step: str, *parts: str) -> tuple[str, bool]:
    talk.step, talk.again, talk.pending = step, False, ""
    talk.said = " ".join(part for part in parts if part)
    return talk.said, True


def _bye(talk: Talk, *parts: str) -> tuple[str, bool]:
    text, _ = _line(talk, "done", *parts, talk.lines["bye"])
    return text, False


def _repeat(talk: Talk) -> tuple[str, bool]:
    talk.again = True
    return talk.said, True


def _question(talk: Talk) -> str:
    """The question they are being asked, without the news before it."""
    if talk.pending:
        return talk.pending
    if talk.step == "message" and talk.starter:
        return talk.starter
    asked = {"message": "ask_message", "call": "ask_call", "time": "ask_time"}.get(talk.step)
    return talk.lines[asked] if asked else talk.said


def _aside(talk: Talk, said: str, meant: str = "") -> tuple[str, bool] | None:
    """They asked something back in place of an answer. The question then stands as it was."""
    if talk.asides >= ASIDES:
        return None
    if transcript.asks_who(said) or meant == "who":
        talk.asides += 1
        if talk.step == "greet":
            shall = "who_consent" if talk.kind == "consent" else "who_news"
            return f"{talk.lines['who']} {talk.lines[shall]}", True
        return f"{talk.lines['who']} {_question(talk)}", True
    if transcript.asks_louder(said) or meant == "louder":
        talk.asides += 1
        talk.loud = True
        return talk.said, True
    if transcript.asks_again(said) or meant == "again":
        talk.asides += 1
        return talk.said, True
    return None


# --- what they ask about the family ---------------------------------------------------------


def after_yes(talk: Talk) -> str:
    """The news, and what is asked after it."""
    return " ".join(filter(None, (talk.news, talk.starter or talk.lines["ask_message"])))


def _waiting(talk: Talk) -> str:
    """The question to come back to. The greeting is not said twice."""
    if talk.step == "greet" and not talk.pending:
        return talk.lines["who_consent" if talk.kind == "consent" else "who_news"]
    if talk.step == "message" and talk.starter:
        talk.starter = ""  # they have something else in mind: the photo is not brought up again
        return talk.lines["ask_message"]
    return _question(talk)


def _may_be_told(talk: Talk) -> bool:
    """Nothing about the family is said to someone who has not agreed to hear it."""
    return talk.consent or talk.heard or talk.kind == "news"


async def _tell(
    talk: Talk, said: str, graph: FamilyGraph, ctx: ai.Ctx, plan: agent.Plan | None, sure: bool
) -> tuple[str, bool] | None:
    """Answer, and listen again. The open question waits until they have no more to ask. None
    when it may have been a message ("When is Arjun coming?") and nothing was found."""
    talk.questions += 1
    reads = talk.reads or talk.lang
    found = await agent.reply(said, graph, talk.focus, talk.lang, ctx, reads, plan)
    if not sure and not found.facts:
        return None
    waiting = _waiting(talk)
    if found.ask:
        return _ask_for_call(talk, found.ask, graph, waiting, found.text, found.under)
    talk.pending, talk.again = waiting, False
    talk.said, talk.under = found.text, found.under
    return talk.said, True


def _ask_for_call(
    talk: Talk, who: str, graph: FamilyGraph | None, waiting: str, before: str = "", under: str = ""
) -> tuple[str, bool]:
    """Read back whom they want to be phoned by. Only a yes to this passes it on."""
    person = graph.nodes.get(who) if graph and who else None
    talk.call_asked, talk.call_who = False, person.id if person else ""
    if talk.step != "callback":
        talk.returns = (talk.step, waiting)
    key = "elder.ask_call_who" if person else "elder.ask_call"
    values = {"name": person.name} if person else {}
    line = _line(talk, "callback", before, i18n.text(talk.lang, key, values))
    talk.under = " ".join(filter(None, (under, i18n.text(talk.reads or talk.lang, key, values))))
    return line


def _after_call(talk: Talk, *parts: str) -> tuple[str, bool]:
    """Back to what was open when they asked for the call, or on to the goodbye."""
    step, waiting = talk.returns
    if step in ("greet", "message", "confirm"):
        line = _line(talk, step, *parts, waiting)
        talk.said = waiting  # if it has to be said again, only the question is
        return line
    return _bye(talk, *parts)


def _read_back(talk: Talk, said: str, clip: bytes, before: str = "") -> tuple[str, bool]:
    """Say their message to them. Only a yes to this sends it."""
    talk.message = said[:MESSAGE_MAX].rstrip(" .।")
    talk.clip = clip
    shall = talk.lines["read_back_voice" if clip else "read_back"]
    if talk.message.endswith(("?", "!")):
        shall = shall.replace("{message}.", "{message}").replace("{message}।", "{message}")
    return _line(talk, "confirm", before, shall.replace("{message}", talk.message))


async def answer(talk: Talk, heard: str, ctx: ai.Ctx, clip: bytes = b"") -> tuple[str, bool]:
    """(what to say next, whether to listen after it). `heard` is empty for silence; `clip` is
    its sound, which is held only while it may become their message."""
    said = " ".join(heard.split())
    meant, call_me = "", False
    talk.under = ""
    graph = talk.family() if talk.family and said else None
    if not said and talk.pending:  # they have no more questions
        return _line(talk, talk.step, talk.pending)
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
        sounds_so = graph is not None and agent.is_question(talk.lang, said, graph, talk.focus)
        aside = None if sounds_so else _aside(talk, said)
        if aside:
            return aside
        # "Yaaraavathu ... poonaangalaa?" has no word of ours in it, but it is still a question.
        asked_back = graph is not None and "?" in said and len(transcript.words(said)) > 2
        asked = talk.said if talk.pending else _question(talk)
        plan = None
        if sounds_so and _may_be_told(talk) and talk.questions < QUESTIONS:
            # Both at once, so that nobody waits twice. The plan only names what to look up.
            understood, plan = await asyncio.gather(
                ai.understand(asked, said, ctx),
                agent.choose(said, talk.lang, graph, talk.focus, ctx),
            )
        else:
            understood = await ai.understand(asked, said, ctx)
        found = understood.value
        meant, call_me = found["meant"], found["call_me"]
        if found["unwell"]:
            talk.wants_call = True  # the family hears that a call is wanted, and no reason
            text, _ = _line(talk, "done", talk.lines["urgent"])
            return text, False
        # The words decide only when the model did not: "who" and "again" may be about a photo.
        unsure = ("", "unclear", "who", "again") + (("message",) if "?" in said else ())
        asks = meant == "family" or (sounds_so and meant in unsure)
        of_us = asked_back and agent.of_anyone(said)
        asks = asks or (asked_back and meant in ("unclear", "again")) or (of_us and meant in unsure)
        sure = meant != "message" or of_us
        wants = call_me or transcript.asks_for_a_call(said)
        if graph is not None and asks and not wants and talk.step != "stop":
            if not _may_be_told(talk):
                return _line(talk, "greet", talk.lines["who_consent"])
            if talk.step != "greet":
                talk.heard = talk.consent = True
            if talk.questions < QUESTIONS:
                told = await _tell(talk, said, graph, ctx, plan, sure)
                if told:
                    return told
            else:
                return _line(talk, talk.step, _waiting(talk))
        aside = _aside(talk, said, "" if meant == "family" else meant)
        if aside:
            return aside
        if talk.step != "stop" and (meant == "stop" or transcript.may_want_to_stop(said)):
            talk.back, talk.asked = talk.step, _question(talk)
            return _line(talk, "stop", talk.lines["ask_stop"])
        by_name = agent.named(graph, said) if graph is not None else ""
        if graph is not None and wants and talk.step not in ("stop", "time", "call"):
            if not _may_be_told(talk):
                return _line(talk, "greet", talk.lines["who_consent"])
            short = len(transcript.words(said)) <= ONLY_A_CALL
            if talk.step == "callback" and by_name in ("", talk.call_who):
                pass  # "yes, ask her to call me"
            elif talk.step != "message" or short:
                if talk.step != "greet":
                    talk.heard = talk.consent = True
                return _ask_for_call(talk, by_name, graph, _waiting(talk))
            else:
                talk.call_asked, talk.call_who = True, by_name
        if talk.pending and not (
            talk.step == "message"
            and meant in ("message", "")
            and not (transcript.is_yes(talk.lang, said) or _nothing_to_say(talk, said, meant))
        ):
            # "Oh, how nice" is no answer to a question that was asked a while ago.
            return _line(talk, talk.step, talk.pending)

    lines = talk.lines
    if talk.step == "stop":
        if said and (meant == "stop" or _yes(talk, said, meant)):
            talk.stop = True
            text, _ = _line(talk, "done", lines["consent_no"])
            return text, False
        # Not the end of the calls, and no yes to anything either: the question stands.
        talk.step = talk.back
        if talk.step == "greet":
            key = "who_consent" if talk.kind == "consent" else "who_news"
            return _line(talk, "greet", lines[key])
        return _line(talk, talk.step, talk.asked)
    if talk.step == "greet":
        yes = _yes(talk, said, meant)
        if yes is None and not talk.again:
            return _repeat(talk)
        if yes is None and talk.kind == "consent":
            talk.unclear = True
            return _bye(talk, lines["later"])
        if not yes:
            if talk.kind == "consent":
                text, _ = _line(talk, "done", lines["consent_no"])
                return text, False
            return _bye(talk)
        talk.consent = True
        return _line(talk, "message", after_yes(talk))
    # They answered after the news was read, so they have heard it.
    talk.heard = True
    talk.consent = True
    if talk.step == "message":
        starter, talk.starter = talk.starter, ""
        if not said or _nothing_to_say(talk, said, meant):
            if starter:  # nothing about the photo; there may be something else
                return _line(talk, "message", lines["ask_message"])
            return _on_to_the_call(talk, graph)
        if graph is None and (call_me or transcript.asks_for_a_call(said)):
            talk.wants_call = True  # "and ask Arjun to call me"
        thanks = i18n.text(talk.lang, "elder.starter_thanks") if starter else ""
        return _read_back(talk, said, clip, thanks)
    if talk.step == "confirm":
        yes = bool(said) and _yes(talk, said, meant)
        if call_me and yes is not False:
            # "Yes, tell Meena to call" is a yes to the call. Whether to send is asked again.
            talk.wants_call = True
            yes = None
        elif yes is None and meant == "message" and not transcript.is_yes(talk.lang, said):
            return _read_back(talk, said, clip)  # "no, tell them this": the new words count
        if yes is None and not talk.again:
            return _repeat(talk)
        talk.confirmed = bool(yes)
        told = lines["sent" if yes else "not_sent"]
        return _on_to_the_call(talk, graph, told)
    if talk.step == "callback":
        yes = bool(said) and _yes(talk, said, meant)
        if yes is None and (call_me or meant == "time" or transcript.asks_for_a_call(said)):
            yes = True
        if yes is None and not talk.again:
            return _repeat(talk)
        if not yes:
            talk.call_who = ""
            return _after_call(talk, i18n.text(talk.lang, "elder.all_right"))
        talk.wants_call = True
        if meant == "time":  # "yes, after dinner"
            talk.call_time = said[:TIME_MAX]
            return _after_call(talk, lines["sent"])
        return _line(talk, "time", lines["ask_time"])
    if talk.step == "call":
        yes = bool(said) and _yes(talk, said, meant)
        if yes is not False or transcript.asks_for_a_call(said):
            yes = yes or call_me or meant == "time" or transcript.asks_for_a_call(said) or None
        if yes is None and not talk.again:
            return _repeat(talk)
        if not yes:
            return _bye(talk)
        if by_name:  # "yes, Ananya": the name may have been misheard
            return _ask_for_call(talk, by_name, graph, _question(talk))
        talk.wants_call = True
        if meant == "time":  # "yes, after dinner"
            talk.call_time = said[:TIME_MAX]
            return _bye(talk, lines["sent"])
        return _line(talk, "time", lines["ask_time"])
    if talk.step == "time":
        if said and not _short_no(talk.lang, said) and meant != "no":
            talk.call_time = said[:TIME_MAX]
        return _after_call(talk, lines["sent"])
    raise ApiError(409)


def _on_to_the_call(talk: Talk, graph: FamilyGraph | None, *told: str) -> tuple[str, bool]:
    """What is left to ask about a call: nothing that they have answered already."""
    if talk.returns[0] and (talk.wants_call or not talk.call_asked):
        return _bye(talk, *told)  # asked and answered earlier in the call
    if talk.wants_call:
        return _line(talk, "time", *told, talk.lines["ask_time"])
    if talk.call_asked:
        return _ask_for_call(talk, talk.call_who, graph, "", *told)
    return _line(talk, "call", *told, talk.lines["ask_call"])


def line_to_start(talk: Talk) -> tuple[str, bool]:
    return _line(talk, "greet", talk.first)


def prepare(talk: Talk, text: str, ctx: ai.Ctx) -> None:
    """Start making a line's sound before it is needed, so nobody waits in silence."""
    if text and text not in talk.ready:
        talk.ready[text] = asyncio.create_task(_sound(talk, text, ctx))


def prepare_next(talk: Talk, ctx: ai.Ctx) -> None:
    """The line that follows when they say yes, made while they are still answering."""
    lines = talk.lines
    after = {
        "message": (lines["ask_message" if talk.starter else "ask_call"],),
        "confirm": (lines["sent"], lines["ask_time" if talk.wants_call else "ask_call"]),
        "call": (lines["ask_time"],),
        "time": (lines["sent"], lines["bye"]),
    }.get(talk.step, ())
    prepare(talk, " ".join(after), ctx)


async def voice(talk: Talk, text: str, ctx: ai.Ctx) -> str | None:
    """The line as audio, base64 WAV. None when there is no voice; the browser may speak."""
    early = talk.ready.get(text)  # kept, so that "say it again" is quick too
    if early and not talk.loud and early.get_loop() is asyncio.get_running_loop():
        return await early
    return await _sound(talk, text, ctx)


async def _sound(talk: Talk, text: str, ctx: ai.Ctx) -> str | None:
    # Only fixed lines are kept on disk. The others carry names or people's words.
    fixed = text in (talk.lines["ask_message"], talk.lines["ask_call"], talk.lines["ask_time"])
    pace, loudness = (SLOWER, LOUDER) if talk.loud else (PACE, LOUD)
    found = (
        await ai.speak(text, talk.lang, "agent", ctx, keep=fixed, pace=pace, loudness=loudness)
    ).value
    if isinstance(found, str):
        found = (config.settings().data / found).read_bytes()
    return base64.b64encode(found).decode() if found else None

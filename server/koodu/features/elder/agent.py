"""Answers what a grandparent asks about their family, in the middle of a call.

One path for every question: choose a read-only tool, run it on the family graph, and say what
came back. Sarvam's model chooses the tool and words the longer answers; when it cannot be
asked, both are done here from word lists and fixed lines, and nothing else changes.

The tools only read. Sending a message, asking someone to phone and stopping the calls are not
among them: those stay in `talk.py`, behind a read-back and a clear yes.

The graph is read again for every question, so what was deleted a minute ago is not told. What
was last spoken of (`Focus`) is kept with the call, in memory, and goes when it ends.
"""

from __future__ import annotations

import asyncio
from collections.abc import Callable
from dataclasses import dataclass, field

from koodu import ai, i18n
from koodu.ai import family
from koodu.features.elder.family_graph import (
    PICTURES,
    TOLD,
    Fact,
    FamilyGraph,
    Kind,
    Node,
    same_name,
)
from koodu.features.elder.transcript import words
from koodu.languages import written_in

MOST = 3  # things told in one answer without a model
LOOKED_AT = 12  # things a model may answer from
READ_OUT = 900  # characters of a story told again
PLAIN = 25  # words: one short thing is said as it is, with no model to wait for


@dataclass
class Focus:
    """What was last spoken of, so that "she" and "that photo" mean something."""

    person: str = ""
    item: str = ""
    told: list[str] = field(default_factory=list)


@dataclass(frozen=True)
class Plan:
    tool: str
    person: str = ""  # an id from the graph
    about: str = ""
    day: str = "any"
    source: str = "words"  # or "model"


@dataclass(frozen=True)
class Reply:
    text: str
    facts: tuple[Fact, ...] = ()
    under: str = ""  # the same in the language of whoever holds the phone, when it is known
    ask: str = ""  # a person who would know: the call offers to ask them to phone


# --- hearing a question ---------------------------------------------------------------------
# Used when no model is asked, and to tell "who sent that photo?" from "who is this?". Words are
# matched from their start, so endings do not matter. A speaker must check them (NEEDS HUMAN).

_ASK = {
    "en": "who whose what when which where how did does has",
    "hi": "कौन किसने किसकी क्या कब कौनसी कहाँ कैसे कैसी",
    "kn": "ಯಾರು ಯಾರ ಏನು ಯಾವಾಗ ಯಾವ ಎಲ್ಲಿ ಹೇಗ",
    "ta": "யார் யாரு என்ன எப்ப எந்த எங்க எப்படி",
    "te": "ఎవరు ఎవరి ఏమి ఏం ఎప్పుడు ఏ ఎక్కడ ఎలా",
    "ml": "ആര് ആരാ എന്ത് എപ്പോ ഏത് എവിടെ എങ്ങനെ",
    "mr": "कोण कोणी काय कधी कुठे कसा कशी",
    "gu": "કોણ કોણે શું ક્યારે કયો કયા કેમ",
    "bn": "কে কার কী কি কখন কোন কোথায় কেমন",
    "pa": "ਕੌਣ ਕਿਸ ਕੀ ਕਦੋਂ ਕਿਹੜੀ ਕਿੱਥੇ ਕਿਵੇਂ",
    "od": "କିଏ କାହାର କଣ କେବେ କେଉଁ କେମିତି",
    "as": "কোন কাৰ কি কেতিয়া ক'ত কেনে",
}
_PHOTO = (
    "photo photograph picture फोटो तस्वीर चित्र ಫೋಟೋ ಚಿತ್ರ போட்டோ ஃபோட்டோ புகைப்பட படம் படத்த ఫోటో "
    "బొమ్మ ഫോട്ടോ ചിത്ര ફોટો તસવીર ছবি ফটো ਫੋਟੋ ਤਸਵੀਰ ଫଟୋ ଛବି ফটো"
).split()
_STORY = (
    "story stories memory कहानी किस्सा ಕಥೆ ಕತೆ கதை కథ കഥ गोष्ट વાર્તા গল্প কাহিনী ਕਹਾਣੀ ଗପ କାହାଣୀ".split()
)
_SHARED = (
    "share sent send post wrote write said say told tell doing news happen birthday "
    "भेज लिख कहा बता ಕಳಿಸ ಬರೆ ಹೇಳ அனுப்ப எழுத சொன்ன పంప రాస చెప్ప അയച്ച എഴുത പറഞ്ഞ पाठव म्हण મોકલ "
    "લખ કહ્ পাঠ লিখ বল ਭੇਜ ਲਿਖ ਦੱਸ ପଠ ଲେଖ କହ"
).split()
_AFTER = (
    "after afterwards next then बाद ನಂತರ ಆಮೇಲೆ பிறகு அப்புறம் తర్వాత പിന്നെ नंतर પછી পরে ਬਾਅਦ ପରେ".split()
)
_AGAIN = "again once repeat फिर दोबारा ಮತ್ತೆ மறுபடி மீண்டும் మళ్ళీ మళ్లీ വീണ്ടും पुन्हा ફરી আবার ਫਿਰ ପୁଣି".split()
_ELSE = "else more another और ಇನ್ನ இன்ன வேற ఇంకా വേറെ आणखी બીજ আর ਹੋਰ ଆଉ".split()
_DAYS = {
    "today": "today morning आज ಇವತ್ತು ಇಂದು இன்று இன்னிக்கு ఈరోజు ഇന്ന് આજે আজ ਅੱਜ ଆଜି".split(),
    "yesterday": "yesterday कल ನಿನ್ನೆ நேற்று நேத்து నిన్న ഇന്നലെ काल ગઈકાલ গতকাল ਕੱਲ੍ਹ କାଲି".split(),
}
_OF_IT = "when who wrote write written".split()  # "when was that?", "what did they write?"
_TELL_ME = ("tell me about", "tell me more", "tell me what", "tell me that", "anything about")
_ANY = ("anyone", "anybody", "anything", "someone")
_TO_PASS_ON = ("tell", "ask", "say", "wish", "give", "remind")
_FILLER = set(
    "happen happened doing been going today yesterday morning evening week again else more"
    " another after afterwards next then should could would ask asked know knows sent post posted"
    " wrote write written told says news family everyone tell talk there time lovely nice please"
    " memory memories stories photos pictures photographs koodu call phone can will might".split()
)


def _starts(said: list[str], known: list[str]) -> bool:
    return any(word.startswith(start) for word in said for start in known)


def _named(graph: FamilyGraph, said: list[str]) -> Node | None:
    """The one person these words name, or None when it is nobody, or not clear."""
    found = [p for p in graph.people() if any(same_name(p.name, word) for word in said)]
    return found[0] if len(found) == 1 else None


def named(graph: FamilyGraph, text: str) -> str:
    """The user id of the family member these words name. The grandparent is not one."""
    found = _named(graph, words(text))
    return found.id if found and found.id != graph.elder else ""


def is_question(lang: str, text: str, graph: FamilyGraph, focus: Focus) -> bool:
    """Do these words ask to be told something about the family?"""
    said = words(text)
    plain = " ".join(said)
    if len(said) < 2:
        return False
    if said[0] in _TO_PASS_ON and said[1] != "me":  # "tell Arjun ...", "ask her what she ate"
        return False
    about = _starts(said, _PHOTO) or _starts(said, _STORY) or _named(graph, said) is not None
    asks = f"{_ASK['en']} {_ASK.get(lang, '')}".split()
    english, own = (
        said[0] in asks,
        _starts(said, _ASK.get(lang, "").split() if lang != "en" else []),
    )
    if said[:2] == ["tell", "me"] and about:
        return True
    if any(phrase in plain for phrase in _TELL_ME):
        return about or len(said) > 3
    if about and _starts(said, _AGAIN):
        return True
    if english or own or said[0] in _ANY:
        spoken_of = bool(focus.item or focus.person)
        return about or _starts(said, _SHARED) or (spoken_of and len(said) > 2)
    return False


# --- choosing a tool ------------------------------------------------------------------------


def _by_words(text: str, graph: FamilyGraph, focus: Focus) -> Plan:
    """The tool these words ask for, without a model."""
    said = words(text)
    person = _named(graph, said)
    day = next((name for name, known in _DAYS.items() if _starts(said, known)), "any")
    who = person.id if person else ""
    left = [w for w in said if w not in _FILLER and not (person and same_name(person.name, w))]
    about = " ".join(w for w in left if not _starts([w], _PHOTO + _STORY))
    subject = bool(graph.terms(about))
    if focus.item and _starts(said, _AGAIN):
        return Plan("story_again")
    if focus.item and "ask" in said and said[0] in ("who", "whom"):
        return Plan("who_to_ask")
    if focus.item and _starts(said, _AFTER) and not person:
        return Plan("what_came_next")
    if _starts(said, _STORY):
        return Plan("related_stories", who or ("" if subject else focus.person), about, day)
    if _starts(said, _PHOTO):
        return Plan("photo_details", who, about, day)
    if subject:
        return Plan("search_family", who, about, day)
    if focus.item and not person and not _starts(said, _ELSE) and _starts(said, _OF_IT):
        return Plan("photo_details")
    if who or focus.person:
        return Plan("member_details", who or focus.person, "", day)
    return Plan("recent_updates", day=day)


async def choose(text: str, lang: str, graph: FamilyGraph, focus: Focus, ctx: ai.Ctx) -> Plan:
    people = [p.name for p in graph.people()]
    spoken = graph.fact(focus.item)
    before = {
        "person": graph.nodes[focus.person].name if focus.person in graph.nodes else "",
        "thing": f"{spoken.item.kind.value}: {spoken.item.name or spoken.item.text}"[:120]
        if spoken
        else "",
    }
    found = (await family.plan(text, people, before, lang, ctx)).value
    if not found:
        return _by_words(text, graph, focus)
    # The model names somebody; which person of this courtyard that is, the graph says.
    match = [p for p in graph.people() if p.name and p.name == found["person"]]
    person = match[0].id if len(match) == 1 else ""
    if found["person"] and not person:
        return Plan("not_about_family", source="model")
    return Plan(found["tool"], person, found["about"], found["day"], "model")


# --- the tools: bounded, read-only, and only what is in the graph ---------------------------


def _on(graph: FamilyGraph, facts: list[Fact], day: str) -> list[Fact]:
    most = {"today": (0, 0), "yesterday": (1, 1), "this_week": (0, 7)}.get(day)
    if most is None:
        return facts
    return [
        f for f in facts if (n := graph.days_ago(f.item)) is not None and most[0] <= n <= most[1]
    ]


def _photo_details(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    if plan.about:
        return graph.search_family_context(plan.about, LOOKED_AT, plan.person, PICTURES)
    if not plan.person and (this := graph.get_photo_context(focus.item)):
        return [this]
    if not plan.person and (this := graph.fact(focus.item)) and plan.day == "any":
        return [this]
    if plan.person:
        return graph.get_person_activity(plan.person, LOOKED_AT, kinds=PICTURES)
    return graph.get_photos(LOOKED_AT)


def _member_details(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    person = plan.person or focus.person
    if not person:
        return []
    if plan.about:
        return graph.search_family_context(plan.about, LOOKED_AT, person)
    return graph.get_person_activity(person, LOOKED_AT)


def _related_stories(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    if plan.about:
        return graph.search_family_context(plan.about, LOOKED_AT, plan.person, TOLD)
    if plan.person:
        return graph.get_related_stories(plan.person, LOOKED_AT)
    return [f for n in graph.of(*TOLD)[:LOOKED_AT] if (f := graph.fact(n.id))]


def _search_family(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    if plan.person:
        if not plan.about:
            return graph.get_person_activity(plan.person, LOOKED_AT)
        return graph.search_family_context(plan.about, LOOKED_AT, plan.person)
    return graph.get_event_context(plan.about, LOOKED_AT)


def _recent_updates(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    return [f for f in graph.get_recent_family_context(LOOKED_AT) if not _own(graph, f)]


def _what_came_next(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    """Whatever the same person shared next, else whatever the family shared next."""
    this = graph.fact(focus.item)
    if this is None:
        return []
    later = [n for n in graph.of(*PICTURES, *TOLD) if n.at > this.item.at]
    facts = [graph.fact(n.id) for n in reversed(later)]
    same = [f for f in facts if this.by and f.by and f.by.id == this.by.id]
    return (same or facts)[:1]


def _this(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    this = graph.fact(focus.item)
    return [this] if this else []


READ: dict[str, Callable[[FamilyGraph, Plan, Focus], list[Fact]]] = {
    "photo_details": _photo_details,
    "member_details": _member_details,
    "related_stories": _related_stories,
    "search_family": _search_family,
    "recent_updates": _recent_updates,
    "story_again": _this,
    "what_came_next": _what_came_next,
    "who_to_ask": _this,
}


def look_up(graph: FamilyGraph, plan: Plan, focus: Focus) -> list[Fact]:
    """The only door from a chosen tool to the family's data."""
    tool = READ.get(plan.tool)
    return _on(graph, tool(graph, plan, focus), plan.day)[:LOOKED_AT] if tool else []


# --- saying it ------------------------------------------------------------------------------


def _own(graph: FamilyGraph, fact: Fact) -> bool:
    """Something the grandparent said themself."""
    return fact.item.kind == Kind.ELDER_NOTE


def _when(graph: FamilyGraph, fact: Fact, lang: str) -> str:
    days = graph.days_ago(fact.item)
    if days is None:
        return ""
    if days < 2:
        return i18n.text(lang, "elder.today" if days == 0 else "elder.yesterday")
    for size, key in ((60, "elder.months_ago"), (14, "elder.weeks_ago"), (1, "elder.days_ago")):
        if days >= size:
            return i18n.text(lang, key, {"n": days // {60: 30, 14: 7, 1: 1}[size]})
    return ""


def _short(text: str, most: int) -> str:
    """Whole sentences, as many as fit."""
    text = " ".join(ai.LINK.sub(" ", text).split())
    return ai._split(text, most)[0] if text else ""


def _line(graph: FamilyGraph, fact: Fact, said: str, lang: str) -> str:
    who = fact.by.name if fact.by else graph.group.name
    key = "elder.photo_caption" if fact.item.kind in PICTURES else "elder.told_story"
    if _own(graph, fact):
        key = "elder.you_said"
    if not said:
        return i18n.text(lang, "elder.photo_plain", {"name": who})
    return i18n.text(lang, key, {"name": who, "caption": said.rstrip(" .।")})


async def _in(lang: str, text: str, ctx: ai.Ctx) -> str:
    """Their words in the language of the call, or nothing when that cannot be done."""
    src = written_in(text, "en")
    if not text or src == lang:
        return text
    said = await ai.translate(text, src, lang, "family", ctx)
    return "" if said.source == "fallback" else said.value


def _words_of(fact: Fact) -> str:
    return fact.item.text or fact.item.shows or fact.item.name


async def _plainly(
    graph: FamilyGraph, facts: list[Fact], lang: str, reads: str, ctx: ai.Ctx, most: int = 240
) -> tuple[str, str]:
    """The facts in fixed lines: (in the language of the call, for whoever holds the phone)."""
    texts = [_short(_words_of(fact), most) for fact in facts]
    spoken = await asyncio.gather(*(_in(lang, text, ctx) for text in texts))
    out, under = [], []
    for fact, text, own in zip(facts, texts, spoken, strict=True):
        out.append(_line(graph, fact, own, lang))
        under.append(_line(graph, fact, text, reads))
        if len(facts) == 1 and (when := _when(graph, fact, lang)):
            out.append(i18n.text(lang, "elder.that_was", {"when": when}))
            under.append(i18n.text(reads, "elder.that_was", {"when": _when(graph, fact, reads)}))
    return " ".join(out), " ".join(under) if reads != lang else ""


async def _to_be_told(facts: list[Fact], ctx: ai.Ctx) -> list[Fact]:
    """Without anything that should not be read aloud to an older person."""
    fine = await asyncio.gather(
        *(
            family.safe(" ".join((f.item.name, f.item.text, f.item.shows)).strip(), ctx)
            if _words_of(f)
            else _true()
            for f in facts
        )
    )
    return [fact for fact, ok in zip(facts, fine, strict=True) if ok]


async def _true() -> bool:
    return True


def _shown(graph: FamilyGraph, fact: Fact) -> dict:
    own = _own(graph, fact)
    item = {
        "who": "you" if own else fact.by.name if fact.by else "",
        "kind": {Kind.MOMENT: "photo", Kind.PHOTO: "photo", Kind.ELDER_NOTE: "message"}.get(
            fact.item.kind, "story"
        ),
        "title": fact.item.name,
        "words": fact.item.text,
        "shows": fact.item.shows,
        "when": _when(graph, fact, "en"),
    }
    return {key: value for key, value in item.items() if value}


def _fixed(key: str, lang: str, reads: str, values: dict | None = None) -> tuple[str, str]:
    said = i18n.text(lang, f"elder.{key}", values or {})
    return said, i18n.text(reads, f"elder.{key}", values or {}) if reads != lang else ""


def _remember(focus: Focus, facts: list[Fact]) -> None:
    if facts:
        focus.item = facts[0].item.id
        focus.person = facts[0].by.id if facts[0].by else focus.person
        focus.told += [f.item.id for f in facts if f.item.id not in focus.told]


async def reply(
    text: str,
    graph: FamilyGraph,
    focus: Focus,
    lang: str,
    ctx: ai.Ctx,
    reads: str | None = None,
) -> Reply:
    """What to say to a question. `focus` is moved to whatever was told."""
    reads = reads or lang
    plan = await choose(text, lang, graph, focus, ctx)
    facts = await _to_be_told(look_up(graph, plan, focus), ctx)
    by_model = plan.source == "model"

    if plan.tool == "who_to_ask" and facts and facts[0].by and not _own(graph, facts[0]):
        by = facts[0].by
        said, under = _fixed("who_to_ask", lang, reads, {"name": by.name})
        return Reply(said, tuple(facts), under, ask=by.id)
    if plan.tool == "story_again" and facts:
        said, under = await _plainly(graph, facts, lang, reads, ctx, READ_OUT)
        return Reply(said, tuple(facts), under)

    if plan.tool == "member_details":
        # "What else?" goes on from what was told; a person asked about anew starts over.
        fresh = [f for f in facts if f.item.id not in focus.told]
        if facts and not fresh and plan.person in ("", focus.person):
            name = graph.nodes[plan.person or focus.person].name
            said, under = _fixed("that_is_all", lang, reads, {"name": name})
            return Reply(said, (), under)
        facts = fresh or facts

    missed = not facts and by_model and plan.tool != "not_about_family" and plan.day == "any"
    if missed:  # their word for it may not be the family's: let the model look at the newest
        facts = await _to_be_told(
            [
                f
                for f in graph.get_recent_family_context(LOOKED_AT)
                if not plan.person or (f.by and f.by.id == plan.person)
            ],
            ctx,
        )
    if not facts:
        said, under = _fixed("not_known", lang, reads)
        return Reply(said, (), under)

    one_short = len(facts) == 1 and len(words(_words_of(facts[0]))) <= PLAIN
    if by_model and (missed or not one_short):
        shown = [_shown(graph, fact) for fact in facts]
        found = (await family.answer(text, shown, lang, ctx)).value
        if found:
            used = [facts[n] for n in found["used"]]
            _remember(focus, used)
            return Reply(found["text"], tuple(used))
        if missed:
            said, under = _fixed("not_known", lang, reads)
            return Reply(said, (), under)
    if plan.tool == "photo_details" or (plan.about and plan.tool != "recent_updates"):
        facts = facts[:1]  # they asked about one thing
    facts = facts[:MOST]
    _remember(focus, facts)
    said, under = await _plainly(graph, facts, lang, reads, ctx)
    return Reply(said, tuple(facts), under)

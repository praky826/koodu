"""`web` mode: the Outcome, read from the transcript the browser sends (CONTRACTS 7).

The browser gets no output variables, so this reads them from what was said. It errs
towards doing less: a message needs a read-back and then a clear yes, and news counts
as heard only when the agent is found to have got past it. The word lists cover the
languages that have them; a speaker must check them (NEEDS HUMAN).
"""

from __future__ import annotations

import re
from difflib import SequenceMatcher

from koodu import i18n
from koodu.features.elder.outcome import MESSAGE_MAX, TIME_MAX, Outcome

# Whole words. English is always accepted beside the call's own language.
YES = {
    "en": "yes yeah yep okay ok sure",
    "hi": "हाँ हां जी ठीक",
    "kn": "ಹೌದು ಸರಿ ಹೂಂ",
    "bn": "হ্যাঁ ঠিক",
    "gu": "હા સારું",
    "ml": "അതെ ശരി",
    "mr": "हो होय चालेल",
    "od": "ହଁ ଠିକ",
    "pa": "ਹਾਂ ਜੀ ਠੀਕ",
    "ta": "ஆம் ஆமா ஆமாம் சரி",
    "te": "అవును సరే",
    "as": "হয় ঠিক",
}
NO = {
    "en": "no not dont don't never stop",
    "hi": "नहीं नही मत",
    "kn": "ಬೇಡ ಇಲ್ಲ",
    "bn": "না",
    "gu": "ના નહીં",
    "ml": "വേണ്ട ഇല്ല",
    "mr": "नाही नको",
    "od": "ନା ନାହିଁ",
    "pa": "ਨਹੀਂ ਨਾ",
    "ta": "வேண்டாம் இல்லை",
    "te": "వద్దు లేదు కాదు",
    "as": "না নালাগে নহয়",
}
STOP = (
    "stop calling",
    "dont call",
    "don't call",
    "do not call",
    "कॉल मत",
    "फोन मत",
    "ಕರೆ ಮಾಡಬೇಡ",
    "ಫೋನ್ ಮಾಡಬೇಡ",
    "அழைக்க வேண்டாம்",
    "కాల్ చేయవద్దు",
)
CALL_ME = (
    "call me",
    "ask them to call",
    "मुझे फोन",
    "मुझे कॉल",
    "ನನಗೆ ಕರೆ",
    "ನನಗೆ ಫೋನ್",
    "எனக்கு போன்",
    "నాకు ఫోన్",
)
CLEAR = 8  # words: a longer answer is not a plain yes
SHORT_NO = 3  # words: "no", "no nothing". A longer answer with "not" in it is a message.
SPLIT = re.compile(r"[\s,.!?;:।॥\"()\-–]+")


def _words(text: str) -> list[str]:
    return [w for w in SPLIT.split(text.casefold().replace("’", "'")) if w]


def _says(table: dict, lang: str, text: str) -> bool:
    known = set(f"{table['en']} {table.get(lang, '')}".split())
    return bool(known & set(_words(text)))


def _is_no(lang: str, text: str) -> bool:
    return _says(NO, lang, text)


def _is_yes(lang: str, text: str) -> bool:
    return len(_words(text)) <= CLEAR and _says(YES, lang, text) and not _is_no(lang, text)


def _has(phrases: tuple, text: str) -> bool:
    plain = " ".join(_words(text))
    return any(" ".join(_words(phrase)) in plain for phrase in phrases)


def words(text: str) -> list[str]:
    return _words(text)


def is_yes(lang: str, text: str) -> bool:
    return _is_yes(lang, text)


def is_no(lang: str, text: str) -> bool:
    return _is_no(lang, text)


def is_short_no(lang: str, text: str) -> bool:
    return len(_words(text)) <= SHORT_NO and _is_no(lang, text)


def asks_to_stop(text: str) -> bool:
    return _has(STOP, text)


def asks_for_a_call(text: str) -> bool:
    return _has(CALL_ME, text) and not _has(STOP, text)


def _like(line: str, said: str) -> bool:
    """Did the agent say this line, perhaps among other words?"""
    line, said = " ".join(_words(line)), " ".join(_words(said))
    if not line:
        return False
    found = SequenceMatcher(None, line, said, autojunk=False).get_matching_blocks()
    return sum(block.size for block in found if block.size > 2) >= 0.7 * len(line)


def _quotes(said: str, read_back: str) -> bool:
    words = _words(said)
    if len(words) < 2:
        return False
    there = set(_words(read_back))
    return sum(w in there for w in words) >= 0.7 * len(words)


def _reply(turns: list[tuple[str, str]], line: str) -> int | None:
    """Where the person answered the agent's line; the last time it was asked wins."""
    found = None
    for i, (role, said) in enumerate(turns[:-1]):
        if role == "bot" and _like(line, said) and turns[i + 1][0] == "user":
            found = i + 1
    return found


def _call_back(turns: list[tuple[str, str]], lang: str) -> tuple[bool, str]:
    """Do they want a phone call, and what did they say about when?"""
    answered = _reply(turns, i18n.text(lang, "elder.ask_call"))
    timed = _reply(turns, i18n.text(lang, "elder.ask_time"))
    wants = any(
        role == "user" and _has(CALL_ME, said) and not _has(STOP, said) for role, said in turns
    )
    if answered is not None:
        answer = turns[answered][1]
        refused = _is_no(lang, answer)
        # The agent asks for a time only after taking the answer as a yes.
        wants = wants or (not refused and (_says(YES, lang, answer) or timed is not None))
    when = turns[timed][1].strip()[:TIME_MAX] if wants and timed is not None else ""
    return wants, when


def _message(turns: list[tuple[str, str]], lang: str) -> str:
    """The words the agent read back and was then clearly told to send; the last wins."""
    found = ""
    timed = _reply(turns, i18n.text(lang, "elder.ask_time"))  # a time is not a message
    for i, (role, said) in enumerate(turns):
        if role != "user" or _is_yes(lang, said) or i == timed:
            continue
        back, answer = turns[i + 1 : i + 2], turns[i + 2 : i + 3]
        if back and answer and back[0][0] == "bot" and answer[0][0] == "user":
            if _quotes(said, back[0][1]):
                found = said if _is_yes(lang, answer[0][1]) else ""
    return found.strip()[:MESSAGE_MAX]


def read(turns: list[tuple[str, str]], lang: str, kind: str) -> Outcome:
    """turns: (role "user" or "bot", text) in order."""
    users = [text for role, text in turns if role == "user"]
    bots = [text for role, text in turns if role == "bot"]
    if not users:  # nobody said a word: a broken microphone is not a no
        return Outcome()
    ask = i18n.text(lang, "elder.ask_message")
    no_more = i18n.text(lang, "elder.consent_no")
    got_past = any(_like(ask, said) for said in bots)
    consent, refused = kind != "consent", False
    if not consent:
        refused = any(_like(no_more, said) for said in bots)
        consent = not refused and (got_past or _is_yes(lang, users[0]))
        refused = refused or (not consent and is_short_no(lang, users[-1]))
    stop = any(_has(STOP, said) for said in users)
    wants_call, call_time = _call_back(turns, lang)
    return Outcome(
        connected=True,
        consent_given=consent,
        consent_refused=refused,
        heard_news=got_past and consent,
        message=_message(turns, lang),
        message_confirmed=bool(_message(turns, lang)),
        wants_call=wants_call,
        call_time=call_time,
        stop=stop,
        message_lang=lang,
    )

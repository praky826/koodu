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
    "ta": "ஆம் ஆமா சரி",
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
# "Yes" said as "go on": counted only in an answer of three words or fewer, because the same
# words can begin a message.
GO_ON = {
    "en": "alright send continue correct right",
    "hi": "बताओ बताइए बोलो बोलिए सुनाओ सुनाइए भेजो भेजिए अच्छा",
    "kn": "ಹೇಳು ಹೇಳಿ ಕಳಿಸು ಕಳಿಸಿ ಕಳುಹಿಸು ಕಳುಹಿಸಿ ಆಯ್ತು ಆಗಲಿ",
    "bn": "বলো বলুন পাঠাও পাঠান আচ্ছা",
    "gu": "કહો બોલો મોકલો",
    "ml": "പറയൂ പറയു അയക്കൂ ആയിക്കോട്ടെ",
    "mr": "सांगा सांग पाठवा पाठव बरं",
    "od": "କୁହ କୁହନ୍ତୁ ପଠାଅ ପଠାନ୍ତୁ",
    "pa": "ਦੱਸੋ ਦੱਸ ਭੇਜੋ ਭੇਜ ਅੱਛਾ",
    "ta": "சொல்லு சொல்லுங்க சொல்லுங்கள் அனுப்பு அனுப்புங்க அனுப்புங்கள் சரிங்க ஆமாம்",
    "te": "చెప్పు చెప్పండి పంపు పంపండి",
    "as": "কওক কোৱা পঠাওক",
}
YES_PHRASES = ("go ahead", "go on", "tell me", "of course", "why not")
# These hold a "no" and mean "that is all right", but only when permission was asked. To "Do
# you want someone to phone you?" they mean "no need".
IDIOMS = (
    "no problem",
    "no issue",
    "no issues",
    "not a problem",
    "don't worry",
    "dont worry",
    "all right",
    "कोई बात नहीं",
    "पर्वा नहीं",
    "ಪರವಾಗಿಲ್ಲ",
    "பரவாயில்லை",
    "పర్వాలేదు",
)
# Said plainly, these end the calls. With a time or a reason beside them (`QUALIFIED`) they
# may only mean "not at night", so the call asks.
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
FOR_GOOD = ("stop calling", "never call", "don't call me again", "dont call me again")
QUALIFIED = set(
    "night morning evening afternoon noon late early today tomorrow before after between until"
    " while when during sleeping but except"
    " रात सुबह शाम दोपहर आज कल देर जब लेकिन"
    " ರಾತ್ರಿ ಬೆಳಿಗ್ಗೆ ಸಂಜೆ ಮಧ್ಯಾಹ್ನ ಇವತ್ತು ನಾಳೆ ಆದರೆ"
    " இரவு இரவில் காலை காலையில் மாலை மாலையில் மதியம் இன்று நாளை ஆனால்"
    " రాత్రి ఉదయం సాయంత్రం మధ్యాహ్నం ఈరోజు రేపు కానీ".split()
)
# Asked of the caller, not answers to it.
WHO = (
    "who is this",
    "who are you",
    "who is it",
    "who's this",
    "who is calling",
    "who is speaking",
    "which company",
    "what company",
    "where are you calling from",
    "what is this about",
    "कौन है",
    "कौन हो",
    "कौन बोल",
    "किस कंपनी",
    "कहाँ से",
    "ಯಾರು ಇದು",
    "ಯಾರು ನೀವು",
    "ನೀವು ಯಾರು",
    "ಯಾರು ಮಾತಾಡ",
    "ಯಾವ ಕಂಪನಿ",
    "யார் இது",
    "யாரு இது",
    "யாரு",
    "யார் பேசுவது",
    "நீங்கள் யார்",
    "நீ யார்",
    "எந்த கம்பெனி",
    "ఎవరు ఇది",
    "ఎవరు మీరు",
    "మీరు ఎవరు",
    "ఎవరు మాట్లాడ",
    "ఏ కంపెనీ",
)
AGAIN = (
    "say it again",
    "say that again",
    "tell me again",
    "once again",
    "once more",
    "again please",
    "please repeat",
    "repeat it",
    "repeat that",
    "what did you say",
    "didn't hear",
    "did not hear",
    "didn't understand",
    "did not understand",
    "फिर से बोल",
    "फिर से कह",
    "फिर से बता",
    "दोबारा बोल",
    "क्या कहा",
    "समझ नहीं",
    "ಮತ್ತೆ ಹೇಳು",
    "ಮತ್ತೆ ಹೇಳಿ",
    "ಇನ್ನೊಮ್ಮೆ",
    "ಏನು ಹೇಳಿದ",
    "ಅರ್ಥ ಆಗಲಿಲ್ಲ",
    "மறுபடியும் சொல்",
    "மீண்டும் சொல்",
    "இன்னொரு தடவை",
    "என்ன சொன்ன",
    "புரியவில்லை",
    "புரியல",
    "మళ్ళీ చెప్ప",
    "మళ్లీ చెప్ప",
    "ఏమన్నారు",
    "అర్థం కాలేదు",
)
AGAIN_ALONE = set("again repeat what pardon sorry huh hello क्या हैलो ಏನು ಹಲೋ என்ன ஹலோ ఏమిటి హలో".split())
LOUDER = (
    "louder",
    "speak up",
    "can't hear",
    "cannot hear",
    "cant hear",
    "slowly",
    "slower",
    "too fast",
    "ज़ोर से",
    "जोर से",
    "सुनाई नहीं",
    "धीरे बोल",
    "धीरे धीरे",
    "ಜೋರಾಗಿ",
    "ಕೇಳಿಸುತ್ತಿಲ್ಲ",
    "ಕೇಳಿಸ್ತಿಲ್ಲ",
    "ನಿಧಾನವಾಗಿ",
    "சத்தமாக",
    "சத்தமா",
    "கேட்கவில்லை",
    "கேக்கல",
    "மெதுவாக",
    "மெதுவா",
    "గట్టిగా",
    "వినిపించడం లేదు",
    "నెమ్మదిగా",
)
ASKING = 7  # words: longer than this is a message that happens to hold those words
CLEAR = 8  # words: a longer answer is not a plain yes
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
    """A plain yes to a question that was just asked."""
    said = _words(text)
    if _is_no(lang, text) and not _has(("why not",), text):
        return False
    if len(said) <= CLEAR and _has(YES_PHRASES, text):
        return True
    if len(said) <= 3 and _says(GO_ON, lang, text):
        return True
    return _is_yes(lang, text)


def is_all_right(text: str) -> bool:
    """ "No problem", "don't worry": a yes to being asked, and no answer to anything else."""
    return len(_words(text)) <= CLEAR and _has(IDIOMS, text) and not _has(STOP, text)


def is_no(lang: str, text: str) -> bool:
    return _is_no(lang, text)


def asks_to_stop(text: str) -> bool:
    """Clearly, and for good."""
    return _has(STOP, text) and (_has(FOR_GOOD, text) or not QUALIFIED & set(_words(text)))


def may_want_to_stop(text: str) -> bool:
    """ "Don't call me at night": ask before ending anything."""
    return _has(STOP, text) and not asks_to_stop(text)


def asks_who(text: str) -> bool:
    return len(_words(text)) <= ASKING and _has(WHO, text)


def asks_louder(text: str) -> bool:
    return len(_words(text)) <= ASKING and _has(LOUDER, text)


def asks_again(text: str) -> bool:
    said = _words(text)
    if len(said) <= 2 and said and set(said) <= AGAIN_ALONE | {"please"}:
        return True
    return len(said) <= ASKING and _has(AGAIN, text)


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
                found = said if is_yes(lang, answer[0][1]) else ""
    return found.strip()[:MESSAGE_MAX]


def read(turns: list[tuple[str, str]], lang: str, kind: str) -> Outcome:
    """turns: (role "user" or "bot", text) in order."""
    users = [text for role, text in turns if role == "user"]
    bots = [text for role, text in turns if role == "bot"]
    if not users:  # nobody said a word: a broken microphone is not a no
        return Outcome()
    ask = i18n.text(lang, "elder.ask_message")
    refused = i18n.text(lang, "elder.consent_no")
    got_past = any(_like(ask, said) for said in bots)
    consent = kind != "consent"
    if not consent and not any(_like(refused, said) for said in bots):
        consent = got_past or is_all_right(users[0]) or is_yes(lang, users[0])
    stop = any(asks_to_stop(said) for said in users)
    wants_call, call_time = _call_back(turns, lang)
    return Outcome(
        connected=True,
        consent_given=consent,
        heard_news=got_past and consent,
        message=_message(turns, lang),
        message_confirmed=bool(_message(turns, lang)),
        wants_call=wants_call,
        call_time=call_time,
        stop=stop,
        message_lang=lang,
    )

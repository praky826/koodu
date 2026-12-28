"""Words without a model: splitting any script into words, comparing them, and the family
words that mean something different depending on who says them."""

from __future__ import annotations

import math
import re
import unicodedata
from collections import Counter
from functools import lru_cache

_STOP = frozenset(
    # English
    "a an and are as at be been but by did do does for from had has have he her hers him his how i "
    "if in into is it its me my of on or our she so than that the their them then there they this "
    "to us was we were what when where which who whom whose why will with you your else also only "
    "first tell about ever one "
    # Tamil
    "யார் யாரு என்ன எங்கே எங்க எப்போது எப்போ எப்படி ஏன் எந்த அந்த இந்த ஒரு என் எங்கள் எங்க நான் நாங்கள் "
    "அவர் அவன் அவள் அவர்கள் அது இது தான் மட்டும் கூட உடன் பற்றி என்று அங்கே இங்கே வேறு போது என்னுடைய "
    # Hindi
    "कौन क्या कहाँ कब कैसे क्यों का की के को में से ने पर और है था थी थे वह यह मैं हम मेरा मेरी मेरे".split()
)

# What a person calls someone, by what it means. Everyone has their own father, so these
# belong to whoever says them.
KIN: dict[str, tuple[str, ...]] = {
    "father": ("father", "dad", "daddy", "papa", "appa", "nanna", "அப்பா", "अप्पा", "पापा", "ಅಪ್ಪ"),
    "mother": ("mother", "mom", "mum", "mummy", "amma", "அம்மா", "माँ", "मम्मी", "ಅಮ್ಮ"),
    "grandmother": (
        *("grandmother", "grandma", "granny", "paati", "patti", "ajji"),
        *("பாட்டி", "दादी", "नानी", "ಅಜ್ಜಿ"),
    ),
    "grandfather": (
        *("grandfather", "grandpa", "thatha", "tatha", "ajja"),
        *("தாத்தா", "दादा", "नाना", "ಅಜ್ಜ"),
    ),
    "brother": ("brother", "anna", "annan", "thambi", "அண்ணன்", "அண்ணா", "தம்பி", "भाई", "भैया"),
    "sister": ("sister", "akka", "thangachi", "அக்கா", "தங்கை", "தங்கச்சி", "दीदी", "बहन"),
    "husband": ("husband", "கணவர்", "வீட்டுக்காரர்", "पति"),
    "wife": ("wife", "மனைவி", "पत्नी"),
    "son": ("son", "மகன்", "बेटा"),
    "daughter": ("daughter", "மகள்", "बेटी"),
    "uncle": (
        *("uncle", "mama", "maama", "chithappa", "periyappa"),
        *("மாமா", "சித்தப்பா", "பெரியப்பா", "चाचा"),
    ),
    "aunt": (
        *("aunt", "aunty", "athai", "chithi", "periyamma", "mami"),
        *("அத்தை", "சித்தி", "பெரியம்மா", "மாமி", "चाची", "बुआ"),
    ),
}
# One person has one of these. A second "my uncle" may be another uncle, so it is asked.
ONLY_ONE = frozenset({"father", "mother", "husband", "wife"})


def plain(text: str) -> str:
    return " ".join(unicodedata.normalize("NFC", text).casefold().split())


def split(text: str) -> list[str]:
    """Words in any script. `\\w` alone would cut Tamil and Hindi words at their vowel signs."""
    out, word = [], []
    for char in plain(text):
        if unicodedata.category(char)[0] in "LMN":
            word.append(char)
        elif word:
            out.append("".join(word))
            word = []
    if word:
        out.append("".join(word))
    return out


def script(text: str) -> str:
    """The script most of its letters are in: Tamil, Latin, Devanagari."""
    seen = Counter(unicodedata.name(c, "?").split()[0].title() for c in text if c.isalpha())
    return seen.most_common(1)[0][0] if seen else ""


def terms(text: str) -> list[str]:
    """The words that carry meaning, once each, in order."""
    return list(dict.fromkeys(w for w in split(text) if w not in _STOP and len(w) > 1))


@lru_cache(maxsize=200_000)
def same(a: str, b: str) -> bool:
    """One word in two endings: மதுரையில் and மதுரைக்கு, walk and walked."""
    if a == b:
        return True
    shared = 0
    for x, y in zip(a, b, strict=False):
        if x != y:
            break
        shared += 1
    short, long = sorted((len(a), len(b)))
    if a.isascii() and b.isascii():
        return shared >= 4 and shared >= short - 1 and long - shared <= 3
    return shared >= 3 and shared >= 0.55 * short


def sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?।॥])\s+|\n+", text) if s.strip()]


@lru_cache(maxsize=20_000)
def kin_of(word: str) -> str:
    """The relation a family word names, with a Tamil or Hindi ending allowed."""
    for kin, names in KIN.items():
        for name in names:
            if word == name or (not name.isascii() and len(name) >= 4 and word.startswith(name)):
                return kin
    return ""


def also_called(name: str) -> list[str]:
    """Other ways to say the family word in a name: Appa Suresh is also father and அப்பா."""
    kin = next(filter(None, map(kin_of, split(name))), "")
    return [word for word in KIN.get(kin, ()) if plain(word) not in plain(name)]


_THEIRS = frozenset(
    "his her their your ur unga avar avan aval அவர் அவரது அவருடைய அவன் அவனது அவனுடைய அவள் அவளது "
    "அவளுடைய அவர்கள் அவர்களது அவர்களுடைய உங்கள் உங்க உன் उसका उसकी उनका उनकी".split()
)
_OURS = ("என்னுடைய", "எங்களுடைய", "நம்முடைய")


def _owner(word: str) -> bool:
    """Whether a family word after this one is somebody else's: Joseph's, ஜோசப்பின், his."""
    word = plain(word)
    if word in _THEIRS:
        return True
    return word.endswith(("'s", "’s", "ின்", "உடைய", "ுடைய")) and word not in _OURS


def kin_here(name: str, guess: str, text: str) -> tuple[str, str]:
    """(relation, whose) as the text itself has it; `whose` is empty for the speaker's own.

    `guess` is a model's reading, and stands only when that family word is right beside the
    name. A family word inside the name needs no guess."""
    said = [w.strip('.,!?;:"“”()') for w in plain(text).split()]
    mine = plain(name).split()
    size = len(mine)
    for at in range(len(said) - size + 1 if mine else 0):
        here = said[at : at + size]
        if not all(
            a.startswith(b[:-1] if len(b) > 3 else b) for a, b in zip(here, mine, strict=True)
        ):
            continue
        for i in (*range(at, at + size), at - 1, at + size):
            if not 0 <= i < len(said):
                continue
            kin = kin_of(said[i].removesuffix("'s").removesuffix("’s"))
            inside = at <= i < at + size
            if not kin or (not inside and kin != guess):
                continue
            if i == at + size and _owner(said[i - 1]):
                continue  # in "Selvi's daughter" Selvi is not the daughter
            before = i - 1
            while before >= 0 and said[before] in _NOT_NAMES:
                before -= 1
            return kin, said[before] if before >= 0 and _owner(said[before]) else ""
    return "", ""


_NOT_NAMES = frozenset("elder younger older little big old late dear".split())


@lru_cache(maxsize=20_000)
def own_name(text: str) -> str:
    """What is left of "my elder brother Raman" without the family words: raman."""
    whole = plain(text).split()
    kept = [w for i, w in enumerate(whole) if i + 1 == len(whole) or not _owner(w)]
    left = split(" ".join(kept))
    return " ".join(w for w in left if w not in _STOP | _NOT_NAMES and not kin_of(w))


# How many generations above the youngest each family word is, and what the youngest call
# someone's relations. Members often go by those names: Paati Lakshmi, Appa Suresh.
_ABOVE = {"grandmother": 2, "grandfather": 2, "father": 1, "mother": 1, "uncle": 1, "aunt": 1}
_TO_THE_YOUNGEST = {
    (1, "father"): {"grandfather"},
    (1, "mother"): {"grandmother"},
    (1, "brother"): {"uncle"},
    (1, "sister"): {"aunt"},
    (1, "husband"): {"father", "uncle"},
    (1, "wife"): {"mother", "aunt"},
    (2, "husband"): {"grandfather"},
    (2, "wife"): {"grandmother"},
    (2, "son"): {"father", "uncle"},
    (2, "daughter"): {"mother", "aunt"},
}


def could_be(kin: str, of: str, who: str) -> bool:
    """Whether `of`'s `kin` may be the one the app knows as `who`, going by the names alone.
    Arjun's mother may be Amma Revathi; Paati Lakshmi's mother may not."""
    called = {k for k in map(kin_of, split(who)) if k}
    above = max((_ABOVE.get(kin_of(w), 0) for w in split(of)), default=0)
    return bool(called & (_TO_THE_YOUNGEST.get((above, kin), set()) if above else {kin}))


def sketch(text: str, size: int = 256) -> list[float]:
    """A stand-in for an embedding: which three-letter pieces the words are made of. It finds
    the same words in other endings, never another word for the same thing."""
    out = [0.0] * size
    for word in terms(text):
        padded = f" {word} "
        for i in range(max(1, len(padded) - 2)):
            n = 0
            for char in padded[i : i + 3]:  # not hash(): that changes with every start
                n = (n * 1_000_003 + ord(char)) % 4_294_967_291
            out[n % size] += 1.0
    length = math.sqrt(math.sumprod(out, out))
    return [x / length for x in out] if length else out

"""Words without a model: splitting any script into words, comparing them, and the family
words that mean something different depending on who says them."""

from __future__ import annotations

import math
import re
import unicodedata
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
    "uncle": ("uncle", "mama", "maama", "மாமா", "சித்தப்பா", "பெரியப்பா", "चाचा"),
    "aunt": ("aunt", "aunty", "athai", "chithi", "அத்தை", "சித்தி", "பெரியம்மா", "चाची", "बुआ"),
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


def kin_of(word: str) -> str:
    """The relation a family word names, with a Tamil or Hindi ending allowed."""
    for kin, names in KIN.items():
        for name in names:
            if word == name or (not name.isascii() and len(name) >= 4 and word.startswith(name)):
                return kin
    return ""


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

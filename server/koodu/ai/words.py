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
    "कौन क्या कहाँ कब कैसे क्यों का की के को में से ने पर और है था थी थे वह यह मैं हम मेरा मेरी मेरे "
    # Marathi, Telugu, Kannada, Malayalam
    "कोण कोणी काय कुठे कधी कसे का आणि आहे होते होता होती तो ती ते मी आम्ही माझा माझी माझे माझ्या "
    "ఎవరు ఏమిటి ఏమి ఎక్కడ ఎప్పుడు ఎలా ఎందుకు ఎంత మరియు నేను మేము నా మా అది ఇది ఆ ఈ ఒక "
    "ಯಾರು ಏನು ಎಲ್ಲಿ ಯಾವಾಗ ಹೇಗೆ ಯಾಕೆ ಎಷ್ಟು ಮತ್ತು ನಾನು ನಾವು ನನ್ನ ನಮ್ಮ ಅದು ಇದು ಆ ಈ ಒಂದು "
    "ആര് ആരാണ് എന്ത് എന്താണ് എവിടെ എപ്പോൾ എപ്പോഴാണ് എങ്ങനെ എന്തിന് എത്ര ഞാൻ ഞങ്ങൾ എന്റെ നമ്മുടെ അത് ഇത് ഒരു "
    # Bengali, Gujarati, Punjabi, Odia
    "কে কি কী কোথায় কখন কবে কেন কত এবং আর আমি আমরা আমার আমাদের এটা সেটা একটা একটি "
    "કોણ કોણે શું ક્યાં ક્યારે કેવી કેમ કેટલા અને છે હતું હતી હું અમે મારા મારી આ તે એક "
    "ਕੌਣ ਕਿਸ ਕੀ ਕਿੱਥੇ ਕਦੋਂ ਕਿਵੇਂ ਕਿਉਂ ਕਿੰਨੇ ਅਤੇ ਹੈ ਸੀ ਮੈਂ ਅਸੀਂ ਮੇਰਾ ਮੇਰੀ ਮੇਰੇ ਨੇ ਦਾ ਦੀ ਦੇ ਇੱਕ "
    "କିଏ କଣ କେଉଁଠି କେବେ କିପରି କାହିଁକି କେତେ ଓ ଏବଂ ମୁଁ ଆମେ ମୋ ମୋର ଆମର ଗୋଟିଏ".split()
)

# What a person calls someone, by what it means. Everyone has their own father, so these
# belong to whoever says them.
KIN: dict[str, tuple[str, ...]] = {
    "father": (
        *("father", "dad", "daddy", "papa", "appa", "nanna", "achan", "baba", "bapa", "pappa"),
        *("அப்பா", "अप्पा", "पापा", "पिता", "पिताजी", "बाबा", "वडील", "ಅಪ್ಪ", "ತಂದೆ"),
        *("నాన్న", "తండ్రి", "അപ്പ", "അച്ഛൻ", "അച്ഛ", "বাবা", "আব্বা", "પપ્પા", "પિતા", "ਪਾਪਾ", "ਪਿਤਾ"),
        *("ବାପା",),
    ),
    "mother": (
        *("mother", "mom", "mum", "mummy", "amma", "aai", "maa"),
        *("அம்மா", "माँ", "मां", "मम्मी", "आई", "ಅಮ್ಮ", "ತಾಯಿ", "అమ్మ", "తల్లి", "അമ്മ"),
        *("মা", "আম্মা", "মায়ের", "મમ્મી", "મા", "ਮੰਮੀ", "ਮਾਂ", "ମାଆ", "ବୋଉ"),
    ),
    "grandmother": (
        *("grandmother", "grandma", "granny", "paati", "patti", "ajji", "nani", "dadi", "aaji"),
        *("ammamma", "nanamma", "achamma", "thakuma", "dida"),
        *("பாட்டி", "அம்மம்மா", "दादी", "नानी", "आजी", "ಅಜ್ಜಿ", "అమ్మమ్మ", "నానమ్మ", "నాయనమ్మ"),
        *("അമ്മമ്മ", "അച്ഛമ്മ", "മുത്തശ്ശി", "ঠাকুমা", "দিদিমা", "দিদা", "দাদি", "নানি"),
        *("દાદી", "નાની", "ਦਾਦੀ", "ਨਾਨੀ", "ଜେଜେମା", "ଆଈ"),
    ),
    "grandfather": (
        *("grandfather", "grandpa", "thatha", "tatha", "ajja", "nana", "aajoba", "dadu"),
        *("muthachan", "appooppan"),
        *("தாத்தா", "दादाजी", "दादा", "नाना", "आजोबा", "ಅಜ್ಜ", "ತಾತ", "తాత", "తాతయ్య", "తాతగారు"),
        *("മുത്തച്ഛൻ", "മുത്തച്ഛ", "അപ്പൂപ്പൻ", "ঠাকুরদা", "দাদু", "নানা", "દાદા", "નાના"),
        *("ਦਾਦਾ", "ਨਾਨਾ", "ଜେଜେ", "ଜେଜେବାପା", "ଅଜା"),
    ),
    "brother": (
        *("brother", "anna", "annan", "thambi", "bhaiya", "chettan"),
        *("அண்ணன்", "அண்ணா", "தம்பி", "भाई", "भैया", "भाऊ", "ಅಣ್ಣ", "ತಮ್ಮ", "అన్న", "అన్నయ్య"),
        *(
            "తమ్ముడు",
            "తమ్ముడ",
            "ചേട്ടൻ",
            "ചേട്ട",
            "അനിയൻ",
            "അനിയ",
            "ভাই",
            "দাদা",
            "ભાઈ",
            "ਭਰਾ",
            "ਵੀਰ",
            "ଭାଇ",
        ),
    ),
    "sister": (
        *("sister", "akka", "thangachi", "didi", "chechi"),
        *("அக்கா", "தங்கை", "தங்கச்சி", "दीदी", "बहन", "बहीण", "बहिण", "ताई", "ಅಕ್ಕ", "ತಂಗಿ", "అక్క"),
        *("చెల్లి", "చెల్లెలు", "ചേച്ചി", "അനിയത്തി", "বোন", "দিদি", "બહેન", "બેન", "ਭੈਣ", "ଭଉଣୀ"),
    ),
    "husband": (
        *("husband", "கணவர்", "வீட்டுக்காரர்", "पति", "नवरा", "ಗಂಡ", "భర్త", "ഭർത്താവ്", "ഭർത്താവ"),
        *("স্বামী", "પતિ", "ਪਤੀ", "ସ୍ୱାମୀ"),
    ),
    "wife": (
        *("wife", "மனைவி", "पत्नी", "बायको", "ಹೆಂಡತಿ", "భార్య", "ഭാര്യ", "স্ত্রী", "પત્ની"),
        *("ਪਤਨੀ", "ସ୍ତ୍ରୀ"),
    ),
    "son": (
        *("son", "மகன்", "बेटा", "बेटे", "मुलगा", "ಮಗ", "కొడుకు", "മകൻ", "ছেলে", "દીકરો", "દીકરા"),
        *("ਪੁੱਤਰ", "ପୁଅ"),
    ),
    "daughter": (
        *("daughter", "மகள்", "बेटी", "मुलगी", "मुली", "ಮಗಳು", "కూతురు", "కూతురి", "മകൾ", "മകള"),
        *("মেয়ে", "દીકરી", "ਧੀ", "ଝିଅ"),
    ),
    "uncle": (
        *("uncle", "mama", "maama", "chithappa", "periyappa", "chacha", "kaka", "kaku"),
        *("மாமா", "சித்தப்பா", "பெரியப்பா", "चाचा", "मामा", "काका", "ताऊ", "फूफा", "मौसा"),
        *("ಮಾವ", "ಸೋದರಮಾವ", "ಚಿಕ್ಕಪ್ಪ", "ದೊಡ್ಡಪ್ಪ", "మామ", "మామయ్య", "మేనమామ", "బాబాయి", "బాబాయ్"),
        *("పెదనాన్న", "അമ്മാവൻ", "അമ്മാവ", "ചെറിയച്ഛൻ", "വലിയച്ഛൻ", "কাকা", "কাকু", "মামা", "জেঠু", "চাচা"),
        *("કાકા", "મામા", "ਚਾਚਾ", "ਮਾਮਾ", "ਤਾਇਆ", "କକା", "ମାମୁଁ", "ମାମୁ", "ବଡ଼ବାପା"),
    ),
    "aunt": (
        *("aunt", "aunty", "athai", "chithi", "periyamma", "mami", "bua", "mausi", "chachi"),
        *("அத்தை", "சித்தி", "பெரியம்மா", "மாமி", "चाची", "बुआ", "मौसी", "मामी", "आत्या", "मावशी", "काकू"),
        *("ಅತ್ತೆ", "ಸೋದರತ್ತೆ", "ಚಿಕ್ಕಮ್ಮ", "ದೊಡ್ಡಮ್ಮ", "అత్త", "మేనత్త", "అత్తయ్య", "పిన్ని", "పెద్దమ్మ"),
        *("അമ്മായി", "ചെറിയമ്മ", "വലിയമ്മ", "পিসি", "মাসি", "কাকিমা", "জেঠিমা", "ফুফু", "খালা"),
        *("ફોઈ", "માસી", "કાકી", "મામી", "ਭੂਆ", "ਮਾਸੀ", "ਚਾਚੀ", "ਮਾਮੀ", "ପିଉସୀ", "ମାଉସୀ", "ଖୁଡ଼ୀ"),
    ),
}
# The relations people choose for each other in the app (people.KIN), as the words above have them.
_CHOSEN = {
    **dict.fromkeys(("elder_sister", "younger_sister"), "sister"),
    **dict.fromkeys(("elder_brother", "younger_brother"), "brother"),
}


def chosen(kin: str) -> str:
    kin = _CHOSEN.get(kin, kin)
    return kin if kin in KIN else ""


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
    """The relation a family word names, with an Indian ending allowed. The longest one that
    fits: അമ്മമ്മ is a grandmother, not the അമ്മ she begins with."""
    found = [
        (len(name), kin)
        for kin, names in KIN.items()
        for name in names
        if word == plain(name)
        or (not name.isascii() and len(name) >= 4 and word.startswith(plain(name)))
    ]
    return max(found, key=lambda pair: pair[0], default=(0, ""))[1]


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

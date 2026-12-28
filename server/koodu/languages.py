"""SPEC Languages as data.

`code` is what the app stores; `sarvam` is what the APIs take (Odia is od-IN).
"""

from dataclasses import dataclass


@dataclass(frozen=True)
class Language:
    code: str
    sarvam: str
    native_name: str
    english_name: str
    set: str  # "A" or "B"
    script: str
    rtl: bool = False
    call: bool = False  # offered for grandparent calls


def _a(code, native, english, script):
    return Language(code, f"{code}-IN", native, english, "A", script, call=True)


def _b(code, native, english, script, *, rtl=False, call=False):
    return Language(code, f"{code}-IN", native, english, "B", script, rtl=rtl, call=call)


_ALL = [
    _a("en", "English", "English", "Latin"),
    _a("hi", "हिन्दी", "Hindi", "Devanagari"),
    _a("bn", "বাংলা", "Bengali", "Bengali"),
    _a("gu", "ગુજરાતી", "Gujarati", "Gujarati"),
    _a("kn", "ಕನ್ನಡ", "Kannada", "Kannada"),
    _a("ml", "മലയാളം", "Malayalam", "Malayalam"),
    _a("mr", "मराठी", "Marathi", "Devanagari"),
    _a("od", "ଓଡ଼ିଆ", "Odia", "Odia"),
    _a("pa", "ਪੰਜਾਬੀ", "Punjabi", "Gurmukhi"),
    _a("ta", "தமிழ்", "Tamil", "Tamil"),
    _a("te", "తెలుగు", "Telugu", "Telugu"),
    _b("as", "অসমীয়া", "Assamese", "Bengali", call=True),
    _b("brx", "बड़ो", "Bodo", "Devanagari"),
    _b("doi", "डोगरी", "Dogri", "Devanagari"),
    _b("ks", "کٲشُر", "Kashmiri", "Arabic", rtl=True),
    _b("kok", "कोंकणी", "Konkani", "Devanagari"),
    _b("mai", "मैथिली", "Maithili", "Devanagari"),
    _b("mni", "ꯃꯩꯇꯩꯂꯣꯟ", "Manipuri", "Meetei Mayek"),
    _b("ne", "नेपाली", "Nepali", "Devanagari"),
    _b("sa", "संस्कृतम्", "Sanskrit", "Devanagari"),
    _b("sat", "ᱥᱟᱱᱛᱟᱲᱤ", "Santali", "Ol Chiki"),
    _b("sd", "سنڌي", "Sindhi", "Arabic", rtl=True),
    _b("ur", "اردو", "Urdu", "Arabic", rtl=True),
]

LANGUAGES: dict[str, Language] = {language.code: language for language in _ALL}

# The first and last letter of each script's block, and the language to take when the person's
# own language is written in another script.
_BLOCKS = {
    "Devanagari": (0x0900, 0x097F, "hi"),
    "Bengali": (0x0980, 0x09FF, "bn"),
    "Gurmukhi": (0x0A00, 0x0A7F, "pa"),
    "Gujarati": (0x0A80, 0x0AFF, "gu"),
    "Odia": (0x0B00, 0x0B7F, "od"),
    "Tamil": (0x0B80, 0x0BFF, "ta"),
    "Telugu": (0x0C00, 0x0C7F, "te"),
    "Kannada": (0x0C80, 0x0CFF, "kn"),
    "Malayalam": (0x0D00, 0x0D7F, "ml"),
    "Ol Chiki": (0x1C50, 0x1C7F, "sat"),
    "Meetei Mayek": (0xABC0, 0xABFF, "mni"),
    "Arabic": (0x0600, 0x06FF, "ur"),
}


def in_script(text: str, lang: str) -> bool:
    """Is most of this in the language's own letters? "Aap kaise hain" is not Hindi to read."""
    letters = [ord(letter) for letter in text if letter.isalpha()]
    if LANGUAGES[lang].script == "Latin":
        theirs = [letter for letter in letters if letter < 0x250]
    else:
        first, last, _ = _BLOCKS[LANGUAGES[lang].script]
        theirs = [letter for letter in letters if first <= letter <= last]
    return 2 * len(theirs) >= len(letters)


def written_in(text: str, own: str) -> str:
    """The language typed words are in, as far as the letters tell: people type Tamil in an app
    they read in English. Latin letters stay the person's own language, since "eppadi irukka"
    cannot be told from English by its letters."""
    seen = {
        name: sum(first <= ord(letter) <= last for letter in text)
        for name, (first, last, _) in _BLOCKS.items()
    }
    script = max(seen, key=seen.get)
    if not seen[script] or LANGUAGES[own].script == script:
        return own
    return _BLOCKS[script][2]

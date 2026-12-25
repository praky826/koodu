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

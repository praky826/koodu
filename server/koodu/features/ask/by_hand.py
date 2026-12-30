"""What the sample family's echoes say, read by hand, so that a new sandbox has its family
map at once and costs nothing. The people and their stories are invented."""

from __future__ import annotations

from functools import cache

from koodu.ai import words
from koodu.features.memories import sample


def _n(name: str, latin: str, kind: str, kin: str = "") -> dict:
    return {"name": name, "latin": latin, "kind": kind, "kin": kin}


def _f(a: int, relation: str, b: int, quote: str) -> dict:
    return {"a": a, "relation": relation, "b": b, "quote": quote}


BY_KEY = {
    "radio": {
        "names": [
            _n("அப்பா", "appa", "person", "father"),
            _n("வானொலி", "radio", "thing"),
            _n("சமையலறை", "kitchen", "place"),
        ],
        "facts": [
            _f(1, "owned", 2, "என் அப்பா வானொலியைப் போடுவார்"),
            _f(0, "lived_in", 3, "நான் அந்தச் சமையலறையில் இருப்பேன்"),
        ],
    },
    "scooter": {
        "names": [
            _n("scooter", "scooter", "thing"),
            _n("grandfather", "grandfather", "person", ""),
            _n("temple", "temple", "place"),
        ],
        "facts": [
            _f(0, "bought", 1, "A second-hand scooter, light blue"),
            _f(2, "went_to", 3, "asked for a ride to the temple"),
        ],
    },
    "proud": {
        "names": [_n("चिट्ठी", "letter", "thing"), _n("हॉस्टल", "hostel", "place")],
        "facts": [
            _f(0, "got", 1, "जब तुमने हॉस्टल से पहली चिट्ठी भेजी थी"),
            _f(0, "owned", 1, "वह चिट्ठी आज भी मेरी अलमारी में है"),
        ],
    },
    "secret": {
        "names": [_n("Pune", "pune", "place")],
        "facts": [_f(0, "did", 1, "I almost took the job in Pune")],
    },
    "cricket": {
        "names": [
            _n("uncle in the corner house", "umpire uncle", "person"),
            _n("street cricket", "street cricket", "event"),
        ],
        "facts": [_f(1, "did", 2, "gave himself the job of umpire for our street cricket")],
    },
    "cycle": {
        "names": [_n("Meera", "meera", "person")],
        "facts": [_f(1, "was_with", 0, "Meera taught me to cycle on the lane behind our house")],
    },
    "mangoes": {
        "names": [_n("Meera", "meera", "person"), _n("Arjun", "arjun", "person")],
        "facts": [_f(1, "was_with", 2, "Meera and Arjun ate nine mangoes before lunch")],
    },
}
REPLY = {
    "names": [_n("scooter", "scooter", "thing")],
    "facts": [
        _f(0, "was_with", -2, "it stopped halfway and we both walked"),
        _f(0, "did", 1, "it stopped halfway"),
    ],
}


@cache
def _by_words() -> dict[str, dict]:
    out = {words.plain(s["words"]): BY_KEY[s["key"]] for s in sample.STORIES}
    return out | {words.plain(sample.REPLY["words"]): REPLY}


def found(text: str) -> dict | None:
    return _by_words().get(words.plain(text))

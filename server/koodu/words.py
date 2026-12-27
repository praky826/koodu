"""One place that says what text a person may read, translate or hear.

A feature registers its kinds at import:

    words.register("memory", lambda conn, user, id: (text, lang))   # or raise ApiError(404)

GET /words/{kind}/{id} and GET /words/{kind}/{id}/audio (features/words) then work for it.
"""

from __future__ import annotations

from collections.abc import Callable

from koodu.errors import ApiError

Reader = Callable[[object, object, str], tuple[str, str]]
_readers: dict[str, Reader] = {}


def register(kind: str, reader: Reader) -> None:
    _readers[kind] = reader


def original(conn, user, kind: str, id: str) -> tuple[str, str]:
    """(text, language), or 404 for an unknown kind and for what this person may not see."""
    reader = _readers.get(kind)
    if reader is None:
        raise ApiError(404)
    text, lang = reader(conn, user, id)
    if not text:
        raise ApiError(404)
    return text, lang

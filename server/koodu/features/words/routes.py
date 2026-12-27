"""Read, translate (Mayura or Sarvam Translate) and hear (Bulbul) anything registered in
`koodu.words`. The original always comes back too: a translation never replaces it."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse

from koodu import ai, config, db, limits, words
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.languages import LANGUAGES

router = APIRouter()


async def _in(kind: str, id: str, lang: str, user: User) -> dict:
    if lang not in LANGUAGES:
        raise ApiError(400)
    with db.read() as conn:
        original, source_lang = words.original(conn, user, kind, id)
    out = {"original": original, "lang": source_lang, "text": original, "to": source_lang}
    if source_lang == lang:
        return out | {"source": "original"}
    ctx = ai.Ctx("translate_user", user.id, user.world_id)
    result = await ai.translate(original, source_lang, lang, "translate_user", ctx)
    if result.value is None:
        return out | {"source": "fallback"}
    return out | {"text": result.value, "to": lang, "source": result.source}


@router.get("/words/{kind}/{id}")
async def read(kind: str, id: str, lang: str = "en", user: User = Depends(current_user)):
    """source: original | sarvam | cache | fake (a sample) | fallback (still the original)."""
    return await _in(kind, id, lang, user)


@router.get("/words/{kind}/{id}/audio")
async def hear(kind: str, id: str, lang: str = "en", user: User = Depends(current_user)):
    """404 when there is no voice: the browser's own may read it, and says so."""
    found = await _in(kind, id, lang, user)
    with db.write() as conn:
        limits.take(conn, "ask_ai", user.id)
    ctx = ai.Ctx("wrapped_audio", user.id, user.world_id)
    result = await ai.speak(found["text"], found["to"], "wrapped_audio", ctx)
    if result.value is None:
        raise ApiError(404)
    return FileResponse(
        config.settings().data / result.value,
        media_type="audio/wav",
        headers={"Cache-Control": "no-store"},
    )

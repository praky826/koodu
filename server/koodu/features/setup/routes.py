"""HTTP routes (CONTRACTS 2, T6 rows).

A person's words are only passed to the AI gateway: they are not stored or logged here.
"""

from __future__ import annotations

import json
from datetime import timedelta

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from pydantic import BaseModel

from koodu import ai, clock, config, db, i18n, policy, words
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.languages import LANGUAGES

router = APIRouter()

MAX_AUDIO = 5 * 1024 * 1024
OPEN_FOR = timedelta(minutes=2)  # how long an opened photo stays open (R8)


def _quality(code: str) -> str:
    """ "full", "draft" or "none": what the catalogue file says of itself."""
    if code == "en":
        return "full"
    path = config.ROOT / "web" / "src" / "i18n" / f"{code}.json"
    if not path.is_file():
        return "none"
    return json.loads(path.read_text(encoding="utf-8"))["_meta"]["quality"]


@router.get("/languages")
def languages():
    return [
        {
            "code": language.code,
            "native_name": language.native_name,
            "english_name": language.english_name,
            "set": language.set,
            "rtl": language.rtl,
            "catalogue": _quality(language.code),
        }
        for language in LANGUAGES.values()
    ]


@router.post("/setup/transcribe")
async def transcribe(
    audio: UploadFile = File(),
    lang: str = Form(),
    tidy: bool = Form(False),
    user: User = Depends(current_user),
):
    """`tidy` is for writing a person can send; without it, the exact words (a name)."""
    if lang not in LANGUAGES:
        raise ApiError(400)
    clip = await audio.read(MAX_AUDIO + 1)
    if len(clip) > MAX_AUDIO:
        raise ApiError(413)
    # `lang` is the voice Koodu uses. For set B that may be another language ("Listen
    # in…"), while the person still speaks their own.
    if LANGUAGES[user.lang].set == "B":
        lang = user.lang
    ctx = ai.Ctx("stt", user.id, user.world_id)
    if tidy:
        result = await make.tidy_speech(clip, lang, ctx)
    else:
        result = await ai.transcribe(clip, lang, ctx)
    if result.value is None:
        raise ApiError(503)
    if tidy:
        return {"text": result.value["text"], "source": result.source}
    return {"text": result.value}


@router.get("/setup/audio/{line}")
def audio_line(line: str, lang: str = "en"):
    """Fixed lines made once by tools/audio_build.py. Never made here: that would spend."""
    # Only known names reach the file system.
    if lang not in LANGUAGES or line not in i18n.english():
        raise ApiError(404)
    path = config.settings().data / "audio" / "lines" / lang / f"{line}.wav"
    if not path.is_file():
        raise ApiError(404)
    return FileResponse(path, media_type="audio/wav")


class Translate(BaseModel):
    kind: str
    id: str
    lang: str


def _open_caption(conn: Conn, user: User, photo_id: str):
    """A caption is shown only while the photo is open in front of this person."""
    row = conn.execute(
        "SELECT p.caption AS text, p.caption_lang AS lang, v.opened_at FROM photo_view v"
        " JOIN photo p ON p.id = v.photo_id WHERE v.photo_id = ? AND v.viewer_id = ?",
        (photo_id, user.id),
    ).fetchone()
    if row is None or not row["opened_at"]:
        return None
    if clock.now(user.world_id) >= clock.parse(row["opened_at"]) + OPEN_FOR:
        return None
    return row


SOURCES = {
    "reply": "SELECT text, lang FROM reply WHERE id = ?",
    "story": "SELECT text, lang FROM story WHERE id = ?",
    "elder": "SELECT text, lang FROM elder_note WHERE id = ?",
}


def _original(user: User, kind: str, id: str) -> tuple[str, str]:
    """The text and its language, or 404 for anything this person cannot see now."""
    with db.read() as conn:
        if not policy.can_see(conn, user.id, kind, id):
            raise ApiError(404)
        if kind == "photo":
            row = _open_caption(conn, user, id)
        else:
            row = conn.execute(SOURCES[kind], (id,)).fetchone()
    if row is None or not row["text"]:
        raise ApiError(404)
    return row["text"], row["lang"] if row["lang"] in LANGUAGES else "en"


@router.post("/translate")
async def translate(body: Translate, user: User = Depends(current_user)):
    if body.kind not in ("photo", *SOURCES) or body.lang not in LANGUAGES:
        raise ApiError(400)
    text, source = _original(user, body.kind, body.id)
    ctx = ai.Ctx("translate_user", user.id, user.world_id)
    result = await ai.translate(text, source, body.lang, "translate_user", ctx)
    if result.value is None:
        raise ApiError(503)
    return {"text": result.value}


# Read aloud under the same rules as translation.
words.register("caption", lambda conn, user, id: _original(user, "photo", id))
words.register("elder_note", lambda conn, user, id: _original(user, "elder", id))

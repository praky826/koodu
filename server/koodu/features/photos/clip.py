"""The few words said with a photo: a short sound file, kept as it was sent."""

from __future__ import annotations

import io
import wave
from pathlib import PurePosixPath

from fastapi import UploadFile

from koodu.errors import ApiError

MAX_BYTES = 1024 * 1024
MAX_SECONDS = 6
MIME = {
    "webm": "audio/webm",
    "ogg": "audio/ogg",
    "mp4": "audio/mp4",
    "m4a": "audio/mp4",
    "wav": "audio/wav",
}


def _is(ext: str, data: bytes) -> bool:
    """The bytes are what the name says."""
    if ext == "webm":
        return data[:4] == b"\x1aE\xdf\xa3"
    if ext == "ogg":
        return data[:4] == b"OggS"
    if ext == "wav":
        return data[:4] == b"RIFF" and data[8:12] == b"WAVE"
    return data[4:8] == b"ftyp"


def _wav_seconds(data: bytes) -> float:
    try:
        with wave.open(io.BytesIO(data)) as sound:
            return sound.getnframes() / sound.getframerate()
    except (wave.Error, EOFError, ZeroDivisionError):
        raise ApiError(400) from None


def read(upload: UploadFile, seconds: float | None) -> tuple[bytes, str, str, float]:
    """(bytes, extension, content type, seconds), or 400 or 413.

    Only a WAV says how long it is; for the others the sender's figure is taken, and the
    size limit bounds the rest.
    """
    data = upload.file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ApiError(413)
    ext = PurePosixPath(upload.filename or "").suffix.lower().lstrip(".")
    if ext not in MIME or not _is(ext, data):
        raise ApiError(400)
    if seconds is None or not 0 < seconds <= MAX_SECONDS:
        raise ApiError(400)
    if ext == "wav" and _wav_seconds(data) > MAX_SECONDS:
        raise ApiError(400)
    return data, ext, MIME[ext], seconds

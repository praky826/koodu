"""Uploaded audio, checked by its own bytes: the name and type the browser sent are
never trusted. Files get random names under KOODU_DATA/voice."""

from __future__ import annotations

from typing import BinaryIO

from koodu import config
from koodu.errors import ApiError
from koodu.ids import new_id

MAX_BYTES = 5 * 1024 * 1024


def _kind(data: bytes) -> tuple[str, str] | None:
    """(extension, media type) for webm, ogg, mp4/m4a or wav; None for anything else."""
    if data.startswith(b"\x1a\x45\xdf\xa3"):
        return "webm", "audio/webm"
    if data.startswith(b"OggS"):
        return "ogg", "audio/ogg"
    if data[4:8] == b"ftyp":
        return "m4a", "audio/mp4"
    if data.startswith(b"RIFF") and data[8:12] == b"WAVE":
        return "wav", "audio/wav"
    return None


def read(upload: BinaryIO) -> tuple[bytes, str, str]:
    """(bytes, extension, media type), or 413 when too big and 400 when not audio."""
    data = upload.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise ApiError(413)
    kind = _kind(data)
    if kind is None:
        raise ApiError(400)
    return (data, *kind)


def store(data: bytes, extension: str) -> str:
    """Write one file; give back its path relative to KOODU_DATA."""
    relative = f"voice/{new_id()}.{extension}"
    target = config.settings().data / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return relative


def unlink(files: list[str]) -> None:
    for file in files:
        (config.settings().data / file).unlink(missing_ok=True)

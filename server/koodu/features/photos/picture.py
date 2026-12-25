"""Every upload is drawn again as a small WebP, so no camera metadata survives."""

from __future__ import annotations

import io
from typing import BinaryIO

from PIL import Image, ImageOps

from koodu.errors import ApiError

MAX_SIDE = 1280


def re_encode(upload: BinaryIO) -> bytes:
    try:
        with Image.open(upload) as source:
            image = ImageOps.exif_transpose(source).convert("RGB")
        image.thumbnail((MAX_SIDE, MAX_SIDE))
        image.info.clear()
        out = io.BytesIO()
        image.save(out, "WEBP", quality=82)
    except (OSError, ValueError, SyntaxError, Image.DecompressionBombError):
        raise ApiError(400) from None
    return out.getvalue()

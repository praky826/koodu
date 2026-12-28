"""Serves the built web app, so there is one origin and no CORS."""

from __future__ import annotations

import gzip
import html
from functools import lru_cache

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, PlainTextResponse, Response

from koodu import config, i18n
from koodu.core import groups
from koodu.errors import ApiError

router = APIRouter()

# As they stand in web/index.html. An invite puts its own words there.
SHARE_TITLE = "Koodu"
SHARE_ABOUT = "Call family more. A plant grows when you talk."

DIST = config.ROOT / "web" / "dist"
TYPES = {  # set here: Windows can report .js as text/plain, which the browser refuses
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
}


SQUEEZED = {".html", ".js", ".css", ".json", ".webmanifest", ".svg", ".wasm"}


@lru_cache(maxsize=128)
def _gzip(path, changed: int) -> bytes:
    """Only the app's own files: an answer that holds someone's words is never compressed."""
    return gzip.compress(path.read_bytes(), 6)


def _front(target, token: str) -> Response:
    """The app's page for "/" and for an invite link. A chat app shows its title and picture,
    so whoever gets the link sees who is asking. A link that no longer works says nothing."""
    page = target.read_text(encoding="utf-8")
    page = page.replace('content="/share.jpg"', f'content="{config.settings().origin}/share.jpg"')
    headers = {"Cache-Control": "no-cache"}
    if token:
        headers = {"Cache-Control": "private, no-store", "X-Robots-Tag": "noindex"}
        found = groups.preview(token)
        for old, key in ((SHARE_TITLE, "title"), (SHARE_ABOUT, "text")) if found else ():
            new = html.escape(i18n.text(found["lang"], f"courtyard.preview_{key}", found), True)
            page = page.replace(f'content="{old}"', f'content="{new}"')
    return Response(page, 200, headers, TYPES[".html"])


@router.api_route("/{path:path}", methods=["GET", "HEAD"], include_in_schema=False)
def page(path: str, request: Request):
    if path == "api" or path.startswith("api/"):
        raise ApiError(404)
    root = DIST.resolve()
    target = (root / path).resolve()
    asset = path.startswith("assets/")
    if not (target.is_relative_to(root) and target.is_file()):
        if asset:
            raise ApiError(404)
        target = root / "index.html"  # the web app routes this address itself
        if not target.is_file():
            return PlainTextResponse(
                "The web app is not built yet. Run: npm --prefix web run build", status_code=503
            )
    if target == root / "index.html" and (not path or path.startswith("join/")):
        return _front(target, path.removeprefix("join/"))
    cache = "public, max-age=31536000, immutable" if asset else "no-cache"
    kind = TYPES.get(target.suffix, "application/octet-stream")
    headers = {"Cache-Control": cache}
    if target.suffix in SQUEEZED:
        headers["Vary"] = "Accept-Encoding"
        if "gzip" in request.headers.get("accept-encoding", "") and "range" not in request.headers:
            headers["Content-Encoding"] = "gzip"
            return Response(_gzip(target, target.stat().st_mtime_ns), 200, headers, kind)
    return FileResponse(target, media_type=kind, headers=headers)

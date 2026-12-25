"""Serves the built web app, so there is one origin and no CORS."""

from __future__ import annotations

from fastapi import APIRouter, Request
from fastapi.responses import FileResponse, PlainTextResponse

from koodu import config
from koodu.errors import ApiError

router = APIRouter()

DIST = config.ROOT / "web" / "dist"
TYPES = {  # set here: Windows can report .js as text/plain, which the browser refuses
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json",
    ".webmanifest": "application/manifest+json",
    ".png": "image/png",
    ".svg": "image/svg+xml",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".wasm": "application/wasm",
}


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
    cache = "public, max-age=31536000, immutable" if asset else "no-cache"
    return FileResponse(
        target,
        media_type=TYPES.get(target.suffix, "application/octet-stream"),
        headers={"Cache-Control": cache},
    )

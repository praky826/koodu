"""Origin check, body limit, security headers and a log that carries no tokens."""

from __future__ import annotations

import json
import logging

from koodu import config
from koodu.errors import ApiError

log = logging.getLogger("koodu.request")

MAX_BODY = 12 * 1024 * 1024
CHANGING = {"POST", "PUT", "PATCH", "DELETE"}
WEBHOOKS = "/api/hooks/"  # called by the phone service, which sends no Origin

CSP = "; ".join(
    [
        "default-src 'self'",
        "script-src 'self' blob:",
        "worker-src 'self' blob:",
        "style-src 'self' 'unsafe-inline'",
        "img-src 'self' data: blob:",
        "media-src 'self' data: blob:",
        "font-src 'self' data:",
        "connect-src 'self' https: wss:",  # LiveKit and the voice SDK open sockets
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
        "frame-ancestors 'self'",
    ]
)


def security_headers(path: str) -> list[tuple[bytes, bytes]]:
    headers = {
        "content-security-policy": CSP,
        "x-content-type-options": "nosniff",
        "x-frame-options": "SAMEORIGIN",
        "referrer-policy": "no-referrer",  # invite links are in the address
        "cross-origin-opener-policy": "same-origin",
        "permissions-policy": "camera=(self), microphone=(self), geolocation=()",
    }
    if config.settings().hosted:
        headers["strict-transport-security"] = "max-age=31536000"
    if path.startswith("/api/"):
        headers["cache-control"] = "no-store"
    return [(k.encode(), v.encode()) for k, v in headers.items()]


class _TooBig(Exception):
    pass


class Guard:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        path, method = scope["path"], scope["method"]
        headers = dict(scope["headers"])
        started = []

        async def respond(message):
            if message["type"] == "http.response.start":
                started.append(message["status"])
                present = {name.lower() for name, _ in message["headers"]}
                message["headers"] = list(message["headers"]) + [
                    h for h in security_headers(path) if h[0] not in present
                ]
            await send(message)

        async def refuse(status: int):
            body = json.dumps(ApiError(status).body()).encode()
            await respond(
                {
                    "type": "http.response.start",
                    "status": status,
                    "headers": [(b"content-type", b"application/json")],
                }
            )
            await respond({"type": "http.response.body", "body": body})

        try:
            if method in CHANGING and path.startswith("/api/") and not path.startswith(WEBHOOKS):
                origin = headers.get(b"origin", b"").decode("latin-1")
                if origin != config.settings().origin:
                    return await refuse(403)
            length = headers.get(b"content-length", b"")
            if length.isdigit() and int(length) > MAX_BODY:
                return await refuse(413)
            seen = 0

            async def limited():
                nonlocal seen
                message = await receive()
                seen += len(message.get("body", b""))
                if seen > MAX_BODY:
                    raise _TooBig
                return message

            try:
                await self.app(scope, limited, respond)
            except _TooBig:
                if not started:
                    await refuse(413)
        finally:
            # The route's pattern, never the address: addresses carry invite tokens and secrets.
            route = scope.get("route")
            log.info("%s %s %s", method, getattr(route, "path", "-"), started[:1] or "-")

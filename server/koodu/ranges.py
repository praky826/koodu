"""Sound in parts. Safari asks for the first two bytes of a recording before it will play it,
so every audio answer that is sent whole can also be asked for in pieces (RFC 9110, 14)."""

from __future__ import annotations

import re

ASKED = re.compile(rb"^bytes=(\d*)-(\d*)$")


def part(asked: bytes, size: int) -> tuple[int, int] | None:
    """First and last byte. None: ignore the header; ValueError: nothing there to send."""
    found = ASKED.match(asked.strip())
    if not found or not any(found.groups()):
        return None  # several ranges, or another unit: the whole answer is allowed
    first, last = found.groups()
    if not first:
        if int(last) == 0:
            raise ValueError
        return max(size - int(last), 0), size - 1
    if int(first) >= size:
        raise ValueError
    end = min(int(last), size - 1) if last else size - 1
    return (int(first), end) if end >= int(first) else None


class Ranges:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http" or scope["method"] != "GET":
            return await self.app(scope, receive, send)
        asked = dict(scope["headers"]).get(b"range")
        held = None

        async def reply(message):
            nonlocal held
            if message["type"] == "http.response.start":
                headers = {k.lower(): v for k, v in message["headers"]}
                sound = headers.get(b"content-type", b"").startswith(b"audio/")
                if message["status"] == 200 and sound and b"accept-ranges" not in headers:
                    headers[b"accept-ranges"] = b"bytes"
                    held = message | {"headers": list(headers.items())}
                    return
                return await send(message)
            if held is None:
                return await send(message)
            start, held = held, None
            body = message.get("body", b"")
            if asked and not message.get("more_body"):
                headers = dict(start["headers"])
                try:
                    cut = part(asked, len(body))
                except ValueError:
                    headers[b"content-range"] = f"bytes */{len(body)}".encode()
                    start["status"], body = 416, b""
                else:
                    if cut:
                        headers[b"content-range"] = f"bytes {cut[0]}-{cut[1]}/{len(body)}".encode()
                        start["status"], body = 206, body[cut[0] : cut[1] + 1]
                headers[b"content-length"] = str(len(body)).encode()
                start["headers"] = list(headers.items())
                message = message | {"body": body}
            await send(start)
            await send(message)

        await self.app(scope, receive, reply)

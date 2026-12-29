"""Server-sent events. A hint only says "call the API again" (CONTRACTS 4).

In memory, which is enough because there is exactly one server process.
"""

from __future__ import annotations

import asyncio
import json
import threading

from koodu import db

TYPES = ("pile", "inbox", "snaps", "call", "call_end", "tape", "plant", "elder", "wrapped")
KEEPALIVE_S = 15
_CLOSE = None

_lock = threading.Lock()
_subscribers: dict[str, set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]]] = {}
_closing = False


def _put(loop: asyncio.AbstractEventLoop, queue: asyncio.Queue, item) -> None:
    try:
        loop.call_soon_threadsafe(queue.put_nowait, item)
    except RuntimeError:  # that loop has stopped
        pass


def hint(user_ids, type: str, group_id: str | None = None) -> None:
    """Tell these people something changed. Waits for the current transaction to commit."""
    if type not in TYPES:
        raise ValueError(f"unknown stream event {type!r}")
    ids = set(user_ids)

    def send() -> None:
        event = {"type": type, "group_id": group_id}
        with _lock:
            targets = [sub for user_id in ids for sub in _subscribers.get(user_id, ())]
        for loop, queue in targets:
            _put(loop, queue, event)

    writer = db.current_write()
    if writer:
        writer.after_commit(send)
    else:
        send()


def open_streams() -> None:
    global _closing
    _closing = False


def close_all() -> None:
    """End every stream, so a stop signal is not held up by open connections."""
    global _closing
    _closing = True
    with _lock:
        targets = [sub for subs in _subscribers.values() for sub in subs]
    for loop, queue in targets:
        _put(loop, queue, _CLOSE)


async def events(user_id: str):
    """The body of GET /api/stream for one connection."""
    subscriber = (asyncio.get_running_loop(), asyncio.Queue())
    with _lock:
        _subscribers.setdefault(user_id, set()).add(subscriber)
    try:
        yield ": connected\n\n"
        while not _closing:
            try:
                event = await asyncio.wait_for(subscriber[1].get(), KEEPALIVE_S)
            except TimeoutError:
                yield ": keep-alive\n\n"
                continue
            if event is _CLOSE:
                return
            yield f"data: {json.dumps(event)}\n\n"
    finally:
        with _lock:
            subs = _subscribers.get(user_id)
            if subs:
                subs.discard(subscriber)
                if not subs:
                    del _subscribers[user_id]

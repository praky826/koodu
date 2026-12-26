"""Web push over the network. Never call this with a database transaction open."""

from __future__ import annotations

import json
import logging
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import requests
from pywebpush import WebPushException, webpush

from koodu import clock, config, db

log = logging.getLogger("koodu.notify")

TIMEOUT_S = 10
GONE = (404, 410)


@dataclass(frozen=True)
class Outgoing:
    endpoint: str
    keys: str  # keys_json
    data: str
    ttl: int


def _one(message: Outgoing) -> None:
    settings = config.settings()
    session = requests.Session()
    session.max_redirects = 0  # an address a browser gave must not lead anywhere else
    try:
        webpush(
            {"endpoint": message.endpoint, "keys": json.loads(message.keys)},
            data=message.data.encode(),
            vapid_private_key=settings.vapid_private_key,
            vapid_claims={"sub": settings.vapid_subject},
            ttl=message.ttl,
            timeout=TIMEOUT_S,
            requests_session=session,
        )
    except WebPushException as error:
        status = getattr(error.response, "status_code", None)
        if status in GONE:
            with db.write() as conn:
                conn.execute(
                    "UPDATE push_sub SET dead_at = ? WHERE endpoint = ?",
                    (clock.iso(clock.now()), message.endpoint),
                )
        log.warning("push refused status=%s", status)
    except Exception as error:  # one bad subscription must not stop the others
        # Only the type: the text of these errors holds the address.
        log.warning("push failed error=%s", type(error).__name__)
    finally:
        session.close()


def send_all(messages: list[Outgoing]) -> None:
    if not messages:
        return
    with ThreadPoolExecutor(max_workers=8) as pool:
        list(pool.map(_one, messages))

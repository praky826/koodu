"""The one way a request reaches Sarvam: hold the money, send once, settle.

Request shapes from docs.sarvam.ai, read 26 Dec 2026. Nothing here logs a request, a
response or an error text: they carry people's words and the key.
"""

from __future__ import annotations

import asyncio
import logging
import random
from collections.abc import Awaitable, Callable
from typing import Any

import httpx
from sarvamai import AsyncSarvamAI
from sarvamai.core.api_error import ApiError

from koodu import config
from koodu.ai import spend

log = logging.getLogger("koodu.ai")

TIMEOUT_S = 30

# A step is (the most it can cost, send). send(sdk, options) -> (response, real cost).
# Refused for asking too often (429): nothing was billed, so it may be sent again after a wait.
# Only where someone, or a job, can wait. A new attempt after any other failure could be
# billed twice, so there is none.
WAITS = {"ask": (1.0, 2.5, 5.0, 10.0)}

Step = tuple[int, Callable[[AsyncSarvamAI, dict], Awaitable[tuple[Any, int]]]]


async def _patiently(feature: str, send):
    for wait in WAITS.get(feature, ()):
        try:
            return await send()
        except ApiError as error:
            if error.status_code != 429:
                raise
            # A little apart, so that calls refused together do not come back together.
            await asyncio.sleep(wait * random.uniform(0.7, 1.3))
    return await send()


async def run(feature: str, ctx, steps: list[Step]) -> list | None:
    """Every step's response, or None when refused or when any step failed."""
    key = config.read_env().get("SARVAM_API_KEY", "").strip()
    if not key or not steps:
        return None
    held = spend.hold(feature, sum(worst for worst, _ in steps), ctx)
    if held is None:
        return None
    spent, answers = 0, []
    options = {"max_retries": 0}
    async with httpx.AsyncClient(timeout=TIMEOUT_S) as http:
        sdk = AsyncSarvamAI(api_subscription_key=key, httpx_client=http)
        for worst, send in steps:
            try:
                answer, cost = await _patiently(feature, lambda send=send: send(sdk, options))
            except ApiError as error:
                status = error.status_code or 0
                log.warning("Sarvam failed: status %s, feature %s", status, feature)
                if status == 402:
                    spend.no_credits()
                # A 4xx is refused and not billed. Anything else is unknown.
                spend.settle(held, spent if 400 <= status < 500 else spent + worst)
                return None
            except (httpx.ConnectError, httpx.ConnectTimeout):
                log.warning("Sarvam not reached, feature %s", feature)
                spend.settle(held, spent)  # nothing was sent
                return None
            except Exception as error:
                log.warning("Sarvam failed: %s, feature %s", type(error).__name__, feature)
                spend.settle(held, spent + worst)  # it may have been billed
                return None
            spent += cost
            answers.append(answer)
    spend.settle(held, spent)
    return answers

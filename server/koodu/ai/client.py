"""The one way a request reaches Sarvam: hold the money, send once, settle.

Request shapes from docs.sarvam.ai, read 26 Dec 2026. Nothing here logs a request, a
response or an error text: they carry people's words and the key.
"""

from __future__ import annotations

import logging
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
Step = tuple[int, Callable[[AsyncSarvamAI, dict], Awaitable[tuple[Any, int]]]]


async def run(feature: str, ctx, steps: list[Step]) -> list | None:
    """Every step's response, or None when refused or when any step failed."""
    key = config.read_env().get("SARVAM_API_KEY", "").strip()
    if not key or not steps:
        return None
    held = spend.hold(feature, sum(worst for worst, _ in steps), ctx)
    if held is None:
        return None
    spent, answers = 0, []
    # A retry could be billed twice, so there is none.
    options = {"max_retries": 0}
    async with httpx.AsyncClient(timeout=TIMEOUT_S) as http:
        sdk = AsyncSarvamAI(api_subscription_key=key, httpx_client=http)
        for worst, send in steps:
            try:
                answer, cost = await send(sdk, options)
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

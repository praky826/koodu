"""Sarvam Voice Agents. Shapes from docs.sarvam.ai (instant outbound create, List
attempts), read 26 Dec 2026, and for the browser's signed address from the installed
@sarvam/voice-agents-sdk.

Nothing here retries, and nothing logs an address, a body or a number.
"""

from __future__ import annotations

import logging

import httpx

from koodu import config

log = logging.getLogger("koodu.elder.sarvam")

BASE = "https://apps.sarvam.ai/api"
TIMEOUT_S = 15
PAGES = 5


class NotPlaced(Exception):
    """Sarvam certainly did not place the call, so nothing is billed."""


def agent() -> dict[str, str]:
    env = config.read_env()

    def get(name: str) -> str:
        return env.get(f"SARVAM_AGENT_{name}", "").strip()

    names = ("KEY", "ORG", "WORKSPACE", "APP", "APP_VERSION", "CONNECTION", "NUMBER")
    return {name.lower(): get(name) for name in names}


def version(a: dict) -> int:
    return int(a["app_version"]) if a["app_version"].isdigit() else 0


def _client(a: dict) -> httpx.AsyncClient:
    return httpx.AsyncClient(timeout=TIMEOUT_S, headers={"X-API-Key": a["key"]})


async def dial(
    phone: str, variables: dict, greeting: str, language: str, hook: str | None
) -> str | None:
    """One POST. The attempt id; None when we cannot tell whether it rang."""
    a = agent()
    body = {
        "app_config": {
            "app_id": a["app"],
            "app_version": version(a),
            "connection_config": {
                "connection_id": a["connection"],
                "agent_phone_number": a["number"],
            },
            "agent_variables": variables,
            "app_overrides": {
                "initial_bot_message": greeting,
                "initial_language_name": language,
            },
        },
        "user_config": {"user_phone_number": phone},
    }
    if hook:
        body["webhook_config"] = {"url": hook}
    url = f"{BASE}/outbounds/v1/orgs/{a['org']}/workspaces/{a['workspace']}/outbounds"
    try:
        async with _client(a) as http:
            response = await http.post(url, json=body)
    except (httpx.ConnectError, httpx.ConnectTimeout):
        raise NotPlaced from None  # nothing was sent
    except httpx.HTTPError as error:
        log.warning("outbound call: %s", type(error).__name__)
        return None
    if 400 <= response.status_code < 500:
        log.warning("outbound call refused: status %s", response.status_code)
        raise NotPlaced
    try:
        attempt = response.json()["attempt_id"] if response.status_code == 200 else None
    except (ValueError, KeyError, TypeError):
        attempt = None
    if not isinstance(attempt, str) or not attempt:
        log.warning("outbound call: unclear answer, status %s", response.status_code)
        return None
    return attempt


async def attempts(start: str, end: str) -> list[dict] | None:
    """List attempts between two times. It holds full numbers: keep it in memory only."""
    a = agent()
    url = f"{BASE}/analytics/v1/{a['org']}/{a['workspace']}/{a['app']}/attempts"
    found: list[dict] = []
    query = f"?start_datetime={start}&end_datetime={end}&limit=1000"
    try:
        async with _client(a) as http:
            for _ in range(PAGES):
                response = await http.get(url + query)
                response.raise_for_status()
                page = response.json()
                found += [item for item in page["items"] if isinstance(item, dict)]
                query = page.get("next_page_uri") or ""
                if not query.startswith("?"):
                    break
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        log.warning("list attempts: %s", type(error).__name__)
        return None
    return found


async def signed_url() -> dict | None:
    """What the web SDK asks for before it opens its socket."""
    a = agent()
    url = (
        f"{BASE}/app-runtime/orgs/{a['org']}/workspaces/{a['workspace']}/apps/{a['app']}/url"
        f"?interaction_type=call&version={version(a)}"
    )
    try:
        async with _client(a) as http:
            response = await http.get(url)
            response.raise_for_status()
            found = response.json()
        return {"url": found["url"], "reference_id": found["reference_id"]}
    except (httpx.HTTPError, ValueError, KeyError, TypeError) as error:
        log.warning("signed address: %s", type(error).__name__)
        return None

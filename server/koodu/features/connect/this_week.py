"""What is going on now, written by the team in `content/this-week.en.json`.

A person writes every item, so nothing here comes from a language model. The file is read
each time, so a change shows without a restart. A mistake in it hides the items and is
logged; it never breaks a courtyard's page.
"""

from __future__ import annotations

import json
import logging
from datetime import date

from koodu import config

log = logging.getLogger("koodu.connect")
ACTIONS = ("call", "memory", "moment", "game")


def _checked(item: dict) -> dict:
    date.fromisoformat(item["from"])
    date.fromisoformat(item["until"])
    texts = [item["key"], item["title"], item["starter"], *item["follow"], *item["categories"]]
    if not all(isinstance(text, str) and text.strip() for text in texts):
        raise ValueError("an empty text")
    if not item["categories"] or item["action"] not in ACTIONS:
        raise ValueError("no interest, or an unknown action")
    if ("source" in item or "url" in item) and not (
        item.get("source", "").strip() and item.get("url", "").startswith("https://")
    ):
        raise ValueError("a source needs its name and an https link")
    return item


def items() -> list[dict]:
    try:
        text = (config.ROOT / "content" / "this-week.en.json").read_text(encoding="utf-8")
        return [_checked(item) for item in json.loads(text)["items"]]
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as problem:
        log.error("content/this-week.en.json cannot be used: %s", type(problem).__name__)
        return []


def showing(today: str) -> list[dict]:
    """Those whose days include `today`, in the order the team wrote them."""
    return [item for item in items() if item["from"] <= today <= item["until"]]


def find(key: str) -> dict | None:
    return next((item for item in items() if item["key"] == key), None)

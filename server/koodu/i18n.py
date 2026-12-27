"""Catalogue text. English is merged from strings.en.json files and content/; a
missing or damaged translation shows English, never a blank or a key (CONTRACTS 10).

web/src/i18n/merge.ts builds the same keys for the browser.
"""

from __future__ import annotations

import json
import re
from functools import cache
from pathlib import Path

from koodu import config

PLACEHOLDER = re.compile(r"\{(\w+)\}")


def _load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def content_keys(root: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    content = root / "content"
    for kind, variants in _load(content / "notifications.en.json").items():
        if kind.startswith("_"):
            continue
        for variant in variants:
            out[f"notif.{variant['id']}.title"] = variant["title"]
            out[f"notif.{variant['id']}.body"] = variant["body"]
    for kind, tasks in _load(content / "tasks.en.json").items():
        if kind.startswith("_"):
            continue
        for task in tasks:
            out[f"task.{task['id']}.title"] = task["title"]
            out[f"task.{task['id']}.hint"] = task["hint"]
    for question in _load(content / "questions.en.json")["questions"]:
        out[f"question.{question['id']}"] = question["text"]
    for key, text in _load(content / "elder.en.json").items():
        if not key.startswith("_"):
            out[f"elder.{key}"] = text
    for title in _load(content / "wrapped.en.json")["titles"]:
        out[f"wrapped_title.{title['id']}"] = title["text"]
    for key, text in _load(content / "ui.en.json").items():
        if not key.startswith("_"):
            out[key] = text
    for task_id, steps in _load(content / "steps.en.json").items():
        if not task_id.startswith("_"):
            for n, step in enumerate(steps, 1):
                out[f"step.{task_id}.{n}"] = step
    return out


@cache
def english() -> dict[str, str]:
    src = config.ROOT / "web" / "src"
    merged = content_keys(config.ROOT)
    for path in [src / "i18n" / "strings.en.json", *sorted(src.glob("features/*/strings.en.json"))]:
        if path.is_file():
            merged.update(_load(path))
    return merged


@cache
def catalogue(lang: str) -> dict[str, str]:
    path = config.ROOT / "web" / "src" / "i18n" / f"{lang}.json"
    if lang == "en" or not lang.isalpha() or not path.is_file():
        return {}
    return {key: value for key, value in _load(path).items() if key != "_meta"}


def text(lang: str, key: str, vars: dict | None = None) -> str:
    source = english().get(key, "")
    chosen = catalogue(lang).get(key) or source
    if set(PLACEHOLDER.findall(chosen)) != set(PLACEHOLDER.findall(source)):
        chosen = source
    values = vars or {}
    return PLACEHOLDER.sub(lambda m: str(values.get(m[1], m[0])), chosen)

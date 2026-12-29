"""Real photos for the demo, from a private folder on the server: KOODU_DATA/demo-media.

They are never in the repository, which is public. `media.json` there says where each goes:

    {"scenes": [{"group": "family", "by": "amma", "picture": "dosa", "hours": 3,
                 "caption": "...", "replaces": "dosa", "seen": false, "loves": [], "laughs": []}],
     "games": [{"replaces": "oldhouse", "picture": "studio", "answer": "...", "story": "..."}]}

`picture` is a .webp beside it. Whatever is missing or wrong is left out, and the drawings of
content/demo/ stay: a visitor's demo always starts.
"""

from __future__ import annotations

import json
import logging
import re

from koodu import config

log = logging.getLogger("koodu.demo")
_NAME = re.compile(r"[a-z0-9-]{1,40}")


def _folder():
    return config.settings().data / "demo-media"


def _picture(name) -> bytes | None:
    if not isinstance(name, str) or not _NAME.fullmatch(name):
        return None
    try:
        return (_folder() / f"{name}.webp").read_bytes()
    except OSError:
        return None


def _entries(kind: str) -> list[dict]:
    """Those with a picture, which is under `bytes`."""
    try:
        found = json.loads((_folder() / "media.json").read_text(encoding="utf-8"))[kind]
    except FileNotFoundError:
        return []
    except (OSError, ValueError, KeyError, TypeError):
        log.warning("demo-media/media.json: no usable %s", kind)
        return []
    good = []
    for entry in found if isinstance(found, list) else []:
        data = _picture(entry.get("picture")) if isinstance(entry, dict) else None
        if data:
            good.append(entry | {"bytes": data})
        else:
            log.warning("demo-media: one of the %s has no picture", kind)
    return good


def scenes(groups, people) -> list[dict]:
    """Only those of a sample group, by one of the sample people."""
    good = []
    for entry in _entries("scenes"):
        names = [entry.get("by"), *entry.get("loves", []), *entry.get("laughs", [])]
        hours = entry.get("hours")
        if (
            entry.get("group") in groups
            and all(name in people for name in names)
            and isinstance(hours, int | float)
            and hours > 0
        ):
            good.append(entry)
        else:
            log.warning("demo-media: a scene names a group, person or time that is not there")
    return good


def game(name: str) -> dict | None:
    """What takes the place of the game with this drawing."""
    for entry in _entries("games"):
        texts = (entry.get("answer"), entry.get("story"))
        if entry.get("replaces") == name and all(isinstance(t, str) and t for t in texts):
            return entry
    return None

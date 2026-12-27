"""What there is to tell, and the script that tells it.

Only photos (not those marked "don't use again"), moments kept in the group,
a task total, a new plant stage and that there was a group call. Never a reply,
reaction, story, memory or who was on a call.
"""

from __future__ import annotations

import asyncio
import io
import logging
import re
from dataclasses import dataclass

from PIL import Image

from koodu import ai, config, db, i18n, policy
from koodu.db import Conn
from koodu.languages import LANGUAGES

log = logging.getLogger("koodu.elder")

MAX_PHOTOS = 6
CAPTION_MAX = 120
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)


@dataclass(frozen=True)
class Found:
    upto: int  # the newest event looked at
    photos: list[dict]  # oldest first: id, name, caption, description, file
    tasks: int
    call: bool
    stage: bool

    def __bool__(self) -> bool:
        return bool(self.photos or self.tasks or self.call or self.stage)


def collect(conn: Conn, group_id: str, cursor: int, hidden: set[str] = frozenset()) -> Found:
    """`hidden` is for a play inside the app: the member holding the phone hears nothing of
    someone blocked either way, and the news stops being "told" before the first such photo,
    so the grandparent still hears of it."""
    upto = conn.execute(
        "SELECT COALESCE(MAX(id), 0) FROM event WHERE group_id = ?", (group_id,)
    ).fetchone()[0]
    events = conn.execute(
        "SELECT id, kind, n, ref_id FROM event"
        " WHERE group_id = ? AND id > ? AND id <= ? ORDER BY id",
        (group_id, cursor, upto),
    ).fetchall()
    members = policy.active_members(conn, group_id)
    photos, held = [], []
    for event in events:
        if event["kind"] == "moment":
            row = conn.execute(
                "SELECT m.id, m.owner_id, COALESCE(m.caption, m.transcript, '') AS caption,"
                " '' AS description, '' AS file, u.name, u.handle"
                " FROM moment m JOIN app_user u ON u.id = m.owner_id WHERE m.id = ?",
                (event["ref_id"],),
            ).fetchone()
        elif event["kind"] == "photo":
            row = conn.execute(
                "SELECT p.id, p.owner_id, p.caption, p.description, p.file, u.name, u.handle"
                " FROM photo p JOIN app_user u ON u.id = p.owner_id"
                " WHERE p.id = ? AND p.no_reuse = 0",
                (event["ref_id"],),
            ).fetchone()
        else:
            continue
        if row and row["owner_id"] in hidden:
            held.append(event["id"] - 1)
        elif row and row["owner_id"] in members:
            photos.append(dict(row) | {"name": row["name"] or row["handle"]})
    return Found(
        upto=max(min(held, default=upto), cursor),
        photos=photos,
        tasks=sum(e["n"] for e in events if e["kind"] in ("task", "quest")),
        call=any(e["kind"] == "call" for e in events),
        stage=any(e["kind"] == "stage" for e in events),
    )


def _clean(text: str | None) -> str:
    """People's words as they may be read aloud: no links, cut short."""
    return " ".join(_LINK.sub(" ", text or "").split())[:CAPTION_MAX].rstrip(" .।")


def _jpeg(file: str) -> bytes | None:
    try:
        with Image.open(config.settings().data / file) as image:
            out = io.BytesIO()
            image.convert("RGB").save(out, "JPEG", quality=80)
            return out.getvalue()
    except (OSError, ValueError):
        return None


async def _about(photo: dict, ctx: ai.Ctx) -> str:
    """The caption, else a description of the picture; empty when it should not be read."""
    text = _clean(photo["caption"])
    if not text:
        text = _clean(photo["description"])
        if not text and photo["file"]:
            jpeg = await asyncio.to_thread(_jpeg, photo["file"])
            if jpeg:
                described = await ai.describe(jpeg, ctx)
                text = _clean(described.value)
                if text:
                    with db.write() as conn:
                        conn.execute(
                            "UPDATE photo SET description = ? WHERE id = ?", (text, photo["id"])
                        )
    if text and not (await ai.safe_to_read(text, ctx)).value:
        return ""
    return text


async def script(found: Found, lang: str, ctx: ai.Ctx) -> str:
    """Never call this inside a transaction."""
    if not found:
        return ""
    facts: list[dict] = []
    for photo in found.photos[:MAX_PHOTOS]:
        about = await _about(photo, ctx)
        fact = {"key": "photo_caption" if about else "photo_plain", "name": _clean(photo["name"])}
        facts.append(fact | ({"caption": about} if about else {}))
    if len(found.photos) > MAX_PHOTOS:
        facts.append({"key": "more", "n": len(found.photos) - MAX_PHOTOS})
    if found.tasks:
        facts.append({"key": "tasks", "n": found.tasks})
    if found.call:
        facts.append({"key": "call"})
    if found.stage:
        facts.append({"key": "stage"})
    written = (await ai.news(facts, lang, ctx)).value
    # A set B script was checked inside news(), before it was translated.
    checked = LANGUAGES[lang].set == "B"
    if written and (checked or (await ai.faithful(facts, written, ctx)).value):
        return written
    return " ".join(i18n.text(lang, f"elder.{fact['key']}", fact) for fact in facts)

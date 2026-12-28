"""What there is to tell, and the script that tells it.

Only photos (not those marked "don't use again") and moments kept in the group. Never a
reply, reaction, story or memory, nor anything about tasks, the plant or calls. (Stories kept
for the whole courtyard are told only when they ask: see `agent.py`.)
"""

from __future__ import annotations

import asyncio
import io
import logging
import re
from dataclasses import dataclass

from PIL import Image

from koodu import ai, clock, config, db, policy
from koodu.db import Conn
from koodu.languages import LANGUAGES, written_in

log = logging.getLogger("koodu.elder")

MAX_PHOTOS = 150  # the newest this many are looked at; any older are only counted
AT_ONCE = 4  # photos looked at together
CAPTION_MAX = 120
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)


@dataclass(frozen=True)
class Found:
    upto: int  # the newest event looked at
    photos: list[dict]  # oldest first: id, name, caption, description, file, moment (0 or 1)

    def __bool__(self) -> bool:
        return bool(self.photos)


def collect(conn: Conn, group_id: str, cursor: int, hidden: set[str] = frozenset()) -> Found:
    """`hidden` is for a play inside the app: the member holding the phone hears nothing of
    someone blocked either way, and the news stops being "told" before the first such photo,
    so the grandparent still hears of it."""
    upto = conn.execute(
        "SELECT COALESCE(MAX(id), 0) FROM event WHERE group_id = ?", (group_id,)
    ).fetchone()[0]
    events = conn.execute(
        "SELECT id, kind, ref_id FROM event WHERE group_id = ? AND id > ? AND id <= ? ORDER BY id",
        (group_id, cursor, upto),
    ).fetchall()
    members = policy.active_members(conn, group_id)
    photos, held = [], []
    for event in events:
        if event["kind"] == "moment":
            row = conn.execute(
                "SELECT m.id, m.owner_id, COALESCE(m.caption, m.transcript, '') AS caption,"
                " COALESCE(s.description, '') AS description, m.file, 1 AS moment,"
                " u.name, u.handle FROM moment m JOIN app_user u ON u.id = m.owner_id"
                " LEFT JOIN moment_shows s ON s.moment_id = m.id WHERE m.id = ?",
                (event["ref_id"],),
            ).fetchone()
        elif event["kind"] == "photo":
            row = conn.execute(
                "SELECT p.id, p.owner_id, p.caption, p.description, p.file, 0 AS moment,"
                " u.name, u.handle FROM photo p JOIN app_user u ON u.id = p.owner_id"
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


def keep_description(conn: Conn, photo: dict, text: str) -> None:
    """For a photo that was not deleted while the model looked at it."""
    if photo.get("moment"):
        conn.execute(
            "INSERT OR REPLACE INTO moment_shows(moment_id, description, created_at)"
            " SELECT id, ?, ? FROM moment WHERE id = ?",
            (text, clock.iso(clock.now()), photo["id"]),
        )
    else:
        conn.execute("UPDATE photo SET description = ? WHERE id = ?", (text, photo["id"]))


async def look(photo: dict, ctx: ai.Ctx) -> str:
    """What the picture shows, described once and then kept."""
    text = _clean(photo["description"])
    if text or not photo["file"]:
        return text
    jpeg = await asyncio.to_thread(_jpeg, photo["file"])
    if not jpeg:
        return ""
    text = _clean((await ai.describe(jpeg, ctx)).value)
    if text:
        with db.write() as conn:
            keep_description(conn, photo, text)
    return text


async def _fact(photo: dict, ctx: ai.Ctx) -> dict:
    """`caption` is their words, else what the picture shows. `shows` is both, when there are
    both. A caption that should not be read silences the whole photo."""
    plain = {"key": "photo_plain", "name": _clean(photo["name"])}
    caption = _clean(photo["caption"])
    if caption and not (await ai.safe_to_read(caption, ctx)).value:
        return plain
    # A moment's own words are enough here: a description beside them drowns "My dosa became a
    # map" in plates and bowls. Its picture is looked at when it has none.
    seen = "" if photo.get("moment") and caption else await look(photo, ctx)
    if seen and not (await ai.safe_to_read(seen, ctx)).value:
        seen = ""
    if not (caption or seen):
        return plain
    fact = plain | {"key": "photo_caption", "caption": caption or seen}
    return fact | ({"shows": seen} if caption and seen else {})


def plain(found: Found) -> list[dict]:
    """The facts as people wrote them, with no model asked. For the subtitles of a call."""
    facts = []
    for photo in found.photos[-MAX_PHOTOS:]:
        caption = _clean(photo["caption"]) or _clean(photo["description"])
        key = "photo_caption" if caption else "photo_plain"
        facts.append({"key": key, "name": _clean(photo["name"]), "caption": caption})
    return facts


async def script(found: Found, lang: str, ctx: ai.Ctx) -> str:
    """Never call this inside a transaction."""
    if not found:
        return ""
    turn = asyncio.Semaphore(AT_ONCE)

    async def one(photo: dict) -> dict:
        async with turn:
            return await _fact(photo, ctx)

    facts: list[dict] = await asyncio.gather(*map(one, found.photos[-MAX_PHOTOS:]))
    if len(found.photos) > MAX_PHOTOS:
        facts.append({"key": "more", "n": len(found.photos) - MAX_PHOTOS})
    # A set B script was checked inside news(), before it was translated.
    checked = LANGUAGES[lang].set == "B"
    for _ in range(2):  # the check is strict, and a second script often passes
        written = await ai.news(facts, lang, ctx)
        if written.source == "fallback":
            break
        if checked or (await ai.faithful(facts, written.value, ctx)).value:
            return written.value
    return ai.plain_news([await _to_be_read(fact, lang, ctx) for fact in facts], lang)


async def _to_be_read(fact: dict, lang: str, ctx: ai.Ctx) -> dict:
    """A caption in the language of the call: English in a Tamil sentence is lost on them. Only
    what cannot be translated is left out, and the photo is told without it."""
    words = fact.get("caption", "")
    if not words or written_in(words, "en") == lang:
        return fact
    said = await ai.translate(words, written_in(words, "en"), lang, "text", ctx)
    if said.source == "fallback":
        return {"key": "photo_plain", "name": fact["name"]} if lang != "en" else fact
    return fact | {"caption": said.value.rstrip(" .।")}

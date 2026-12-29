"""What there is to tell, and the script that tells it.

Only photos (not those marked "don't use again") and moments kept in the group. Never a
reply, reaction, story or memory, nor anything about tasks, the plant or calls.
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

MAX_PHOTOS = 150  # the newest this many are looked at; any older are only counted
AT_ONCE = 4  # photos looked at together
CAPTION_MAX = 120
TRIES = 2  # the plain backup tells only the newest few photos, so a wrong script is written again
TOPIC_WORDS = 10  # what a picture is of is a few words; more is a description of it
LOOKS = 2  # a photo with no answer is looked at once more, so that the call can name it
_LINK = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_LEAD = re.compile(
    r"^(?:in\s+)?(?:(?:this|the|an?)\s+)?(?:photo(?:graph)?|picture|image)\s*"
    r"(?:(?:shows|depicts|captures|features|of|is\s+of)\s+|[,:]\s*)",
    re.IGNORECASE,
)
# Where the thing itself ends and how it looks begins: "a phone | lying on a wooden table".
_DETAIL = re.compile(
    r"\s*[,;:.]\s|\s+(?:in|on|with|wearing|sitting|standing|lying|placed|against|beside|near"
    r"|next to|in front of|before|showing|that|which)\s",
    re.IGNORECASE,
)
_ARTICLE = re.compile(r"^(?:An?|The|Some|Two|Three|Four|Five|Several|Many)\b")


@dataclass(frozen=True)
class Found:
    upto: int  # the newest event looked at
    photos: list[dict]  # oldest first: id, name, caption, description, file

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
                " l.description, m.file, u.name, u.handle"
                " FROM moment m JOIN app_user u ON u.id = m.owner_id"
                " LEFT JOIN moment_look l ON l.moment_id = m.id WHERE m.id = ?",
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
            photo = dict(row) | {"name": row["name"] or row["handle"], "kind": event["kind"]}
            if event["kind"] == "moment" and not config.settings().elder_sees_scenes:
                photo |= {"description": "", "file": ""}  # nobody looks at it
            photos.append(photo)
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


def _topic(text: str | None) -> str:
    """What a picture is of, without "The photo shows"; empty when it describes the picture."""
    topic = _LEAD.sub("", _clean(text))
    topic = _ARTICLE.sub(lambda found: found[0].lower(), topic)  # it is said inside a sentence
    return topic if len(topic.split()) <= TOPIC_WORDS else ""


def _named(text: str | None) -> str:
    """As _topic, but a description is cut down to the thing it is about, not thrown away."""
    return _topic(text) or _topic(_DETAIL.split(_LEAD.sub("", _clean(text)), maxsplit=1)[0])


KEEP_LOOK = {
    "photo": "UPDATE photo SET description = :text WHERE id = :id",
    # Nothing is kept for one deleted meanwhile.
    "moment": "INSERT OR REPLACE INTO moment_look(moment_id, description)"
    " SELECT id, :text FROM moment WHERE id = :id",
}


async def _look(photo: dict, ctx: ai.Ctx) -> str:
    """What the picture is of, in a few words, asked once and then kept. A longer
    description kept from before is asked for again."""
    text = _topic(photo["description"])
    if text or not photo["file"]:
        return text
    jpeg = await asyncio.to_thread(_jpeg, photo["file"])
    if not jpeg:
        return ""
    for _ in range(LOOKS):
        seen = await ai.describe(jpeg, ctx)
        if seen.source == "fake" and ctx.world_id:
            return ""  # nobody looked, so a visitor of the demo hears only what was written
        text = _named(seen.value)
        if text:
            break
    else:
        log.warning("no words for what a %s is of", photo["kind"])
    if text:
        with db.write() as conn:
            conn.execute(KEEP_LOOK[photo["kind"]], {"text": text, "id": photo["id"]})
    return text


async def _fact(photo: dict, ctx: ai.Ctx) -> dict:
    """`shows` is what the picture is of. `caption` is their words alone; with both, their
    words are `wrote`. A caption that should not be read silences the whole photo."""
    plain = {"key": "photo_plain", "name": _clean(photo["name"])}
    caption = _clean(photo["caption"])
    if caption and not (await ai.safe_to_read(caption, ctx)).value:
        return plain
    seen = await _look(photo, ctx)
    if seen and not (await ai.safe_to_read(seen, ctx)).value:
        seen = ""
    if caption and seen:
        return plain | {"key": "photo_both", "shows": seen, "wrote": caption}
    if seen:
        return plain | {"key": "photo_shows", "shows": seen}
    if caption:
        return plain | {"key": "photo_caption", "caption": caption}
    return plain


async def script(found: Found, lang: str, ctx: ai.Ctx) -> str:
    """The news, and a line that says it is over. Never call this inside a transaction."""
    if not found:
        return ""
    return f"{await _write(found, lang, ctx)} {i18n.text(lang, 'elder.news_done')}"


async def _write(found: Found, lang: str, ctx: ai.Ctx) -> str:
    turn = asyncio.Semaphore(AT_ONCE)

    async def look(photo: dict) -> dict:
        async with turn:
            return await _fact(photo, ctx)

    facts: list[dict] = await asyncio.gather(*map(look, found.photos[-MAX_PHOTOS:]))
    if len(found.photos) > MAX_PHOTOS:
        facts.append({"key": "more", "n": len(found.photos) - MAX_PHOTOS})
    for _ in range(TRIES):
        written = await ai.news(facts, lang, ctx)
        # A set B script was checked inside news(), before it was translated.
        checked = LANGUAGES[lang].set == "B" or written.source == "fallback"
        if checked or (await ai.faithful(facts, written.value, ctx)).value:
            return written.value
    return ai.plain_news(facts, lang)

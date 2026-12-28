"""Something to ask a grandparent about a photo, so that they talk and not only listen.

A permitted photo, whoever shared it, their caption, what a computer sees in the picture and
what they shared like it before go to the model once. What passes the checks is kept in
`talk_starter`, beside the photo it belongs to and gone with it. A caption outranks what the
computer saw, and a failed try is remembered for a day, so opening a screen a hundred times
costs what opening it once does. Without a question of its own, a photo gets a plain one.

Who asks it: the call, after the news; and the family, who see it under the photo.
"""

from __future__ import annotations

import asyncio
import hashlib
from dataclasses import dataclass
from datetime import timedelta

from koodu import ai, clock, db, i18n
from koodu.ai import family
from koodu.db import Conn
from koodu.features.elder import family_graph, news
from koodu.features.elder.family_graph import Kind
from koodu.features.elder.transcript import words
from koodu.ids import new_id

TRY_AGAIN = timedelta(days=1)
TRIES = 2  # photos that one call may look at for its question


@dataclass(frozen=True)
class Starter:
    item: str  # the photo's id
    text: str
    lang: str
    source: str  # sarvam | cache | fake | fallback
    id: str = ""  # its row; empty for the plain question
    by: str = ""  # who shared the photo


@dataclass(frozen=True)
class _About:
    photo: dict  # as in `news.Found`
    name: str
    words: str
    earlier: str
    others: tuple[str, ...]  # names that must not turn up in a question
    made_from: str


def _column(kind: Kind) -> str:
    return "moment_id" if kind == Kind.MOMENT else "photo_id"


def _read(conn: Conn, group_id: str, item: str, holder: str | None) -> _About | None:
    """What a question may be made from. None for a photo that may not be told of."""
    graph = family_graph.for_grandparent(conn, group_id, holder)
    fact = graph.get_photo_context(item)
    if fact is None or fact.by is None:
        return None
    row = conn.execute(
        f"SELECT file FROM {'moment' if fact.item.kind == Kind.MOMENT else 'photo'} WHERE id = ?",
        (item,),
    ).fetchone()
    before = [
        f.item.text
        for f in graph.search_family_context(fact.item.text, 3, fact.by.id)
        if f.item.id != item and f.item.text and f.item.at < fact.item.at
    ]
    photo = {
        "id": item,
        "moment": int(fact.item.kind == Kind.MOMENT),
        "file": row["file"],
        "caption": fact.item.text,
        "description": fact.item.shows,
    }
    return _About(
        photo,
        fact.by.name,
        fact.item.text,
        before[0] if before else "",
        tuple(p.name for p in graph.people() if p.id != fact.by.id),
        hashlib.sha256(fact.item.text.encode()).hexdigest()[:16],
    )


def _kept(conn: Conn, group_id: str, item: str, about: _About, lang: str) -> list | None:
    """Questions made before from these same words. Empty: a try that failed, not long ago."""
    column = _column(Kind.MOMENT if about.photo["moment"] else Kind.PHOTO)
    rows = conn.execute(
        f"SELECT * FROM talk_starter WHERE {column} = ? AND group_id = ? AND lang = ?"
        " AND made_from = ? ORDER BY asked, created_at, id",
        (item, group_id, lang, about.made_from),
    ).fetchall()
    good = [row for row in rows if row["text"]]
    if good:
        return good
    since = clock.iso(clock.now() - TRY_AGAIN)
    return [] if any(row["created_at"] > since for row in rows) else None


def _keep(group_id: str, item: str, about: _About, lang: str, texts: list[str]) -> bool:
    """False when the photo went away while the question was being made."""
    kind = Kind.MOMENT if about.photo["moment"] else Kind.PHOTO
    column, table = _column(kind), kind.value
    with db.write() as conn:
        there = conn.execute(
            f"SELECT 1 FROM {table}_group WHERE {column} = ? AND group_id = ?", (item, group_id)
        ).fetchone()
        if not there:
            return False
        conn.execute(
            f"DELETE FROM talk_starter WHERE {column} = ? AND group_id = ? AND lang = ?",
            (item, group_id, lang),
        )
        for text in texts or [""]:
            conn.execute(
                f"INSERT INTO talk_starter(id, group_id, {column}, lang, text, made_from,"
                " created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (new_id(), group_id, item, lang, text, about.made_from, clock.iso(clock.now())),
            )
    return True


async def _make(about: _About, lang: str, ctx: ai.Ctx) -> ai.AiResult:
    if about.words and not await family.safe(about.words, ctx):
        return ai.AiResult(None, "fallback")
    shows = await news.look(about.photo, ctx)
    if shows and not await family.safe(shows, ctx):
        shows = ""
    facts = {"name": about.name, "caption": about.words, "shows": shows}
    if about.earlier and await family.safe(about.earlier, ctx):
        facts["earlier"] = about.earlier
    made = await family.starters(facts, lang, ctx)
    if not made.value:
        return made
    told = f"{about.name} {about.words}"  # not `shows`: a computer does not know who it sees
    fine = [text for text in made.value if not _names_someone(text, about.others, told)]
    return ai.AiResult(fine or None, made.source if fine else "fallback")


def _names_someone(text: str, others: tuple[str, ...], told: str) -> bool:
    """A question may not bring in a family member that the photo's own words do not name."""
    known = set(words(told))
    return any(
        family_graph.same_name(name, word)
        for name in others
        for word in words(text)
        if word not in known
    )


def is_kept(conn: Conn, group_id: str, item: str, lang: str, holder: str) -> bool:
    """Whether asking for this photo's question costs nothing."""
    about = _read(conn, group_id, item, holder)
    return about is None or _kept(conn, group_id, item, about, lang) is not None


_making: dict[tuple, asyncio.Task] = {}  # one server process, so two screens share one try


async def for_photo(
    group_id: str, item: str, lang: str, ctx: ai.Ctx, holder: str | None = None
) -> Starter | None:
    """A question about this photo, kept or made now. None when it may not be told of. Never
    call this inside a transaction."""
    with db.read() as conn:
        about = _read(conn, group_id, item, holder)
        kept = _kept(conn, group_id, item, about, lang) if about else []
    if about is None:
        return None
    if kept is None:
        key = (group_id, item, lang, about.made_from)
        task = _making.get(key)
        if task is None or task.get_loop() is not asyncio.get_running_loop():
            task = asyncio.create_task(_make_and_keep(group_id, item, about, lang, ctx))
            _making[key] = task
            task.add_done_callback(lambda _: _making.pop(key, None))
        source = await asyncio.shield(task)
        with db.read() as conn:  # it may have been deleted meanwhile
            if _read(conn, group_id, item, holder) is None:
                return None
            kept = _kept(conn, group_id, item, about, lang) or []
    else:
        source = "cache" if ai._live() else "fake"
    if kept:
        return Starter(item, kept[0]["text"], lang, source, kept[0]["id"], about.name)
    plain = i18n.text(lang, "elder.starter_plain")
    return Starter(item, plain, lang, "fallback", by=about.name)


async def _make_and_keep(group_id: str, item: str, about: _About, lang: str, ctx: ai.Ctx) -> str:
    made = await _make(about, lang, ctx)
    _keep(group_id, item, about, lang, made.value or [])
    return made.source


async def for_news(
    found: news.Found, group_id: str, lang: str, ctx: ai.Ctx, holder: str | None = None
) -> Starter | None:
    """One question for a call: about the newest photo in its news with words of its own, that
    was not asked about before; else about the one before it. The plain question otherwise."""
    if not found:
        return None
    with db.read() as conn:
        graph = family_graph.for_grandparent(conn, group_id, holder)
        asked = {
            row["item"]
            for row in conn.execute(
                "SELECT COALESCE(moment_id, photo_id) AS item FROM talk_starter"
                " WHERE group_id = ? AND lang = ? AND asked > 0",
                (group_id, lang),
            )
        }
    able = [p for p in reversed(found.photos) if graph.get_photo_context(p["id"])]
    fresh = [p for p in able if p["id"] not in asked] or able
    fresh.sort(key=lambda p: not p["caption"])  # stable: the newest with words comes first
    first = None
    for photo in fresh[:TRIES]:
        starter = await for_photo(group_id, photo["id"], lang, ctx, holder)
        if starter and starter.id:
            return starter
        first = first or starter
    return first


def said(conn: Conn, starter: Starter) -> None:
    """It was put into a call, so the next call asks something else."""
    if starter.id:
        conn.execute("UPDATE talk_starter SET asked = asked + 1 WHERE id = ?", (starter.id,))


def spoken(starter: Starter | None, lang: str) -> str:
    """As the call says it: after news of several photos, it says which one it means."""
    if starter is None:
        return ""
    lead = i18n.text(lang, "elder.about_photo", {"name": starter.by})
    return f"{lead} {starter.text}"


async def under(starter: Starter, reads: str, ctx: ai.Ctx) -> str:
    """The same for whoever holds the phone and reads another language."""
    if starter.id:
        said = await ai.translate(starter.text, starter.lang, reads, "starter", ctx)
        text = starter.text if said.source == "fallback" else said.value
    else:
        text = i18n.text(reads, "elder.starter_plain")
    return f"{i18n.text(reads, 'elder.about_photo', {'name': starter.by})} {text}"

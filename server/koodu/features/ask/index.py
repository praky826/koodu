"""Reads echoes in the background and puts them on the map: only those of people who said that
Koodu may read theirs (the `ask_agree` table).

An echo is read when the current engine has not read it yet: a new one, one whose words
changed (a trigger in schema.py sees to that), and every one again when the real AI is
switched on. So no other feature needs to call this one.

The scheduler only starts the reading. Its jobs run one after another, and a courtyard's
first map takes a minute or more, in which no photo would be delivered.
"""

from __future__ import annotations

import asyncio
import logging
from datetime import timedelta

from koodu import ai, clock, db, policy
from koodu.ai import ask
from koodu.db import Conn
from koodu.features.ask import agent, by_hand, graph
from koodu.scheduler import Job

log = logging.getLogger("koodu.ask")

AT_ONCE = 4
# After a failed try. After the last one an echo waits until its words change.
AGAIN = (timedelta(minutes=1), timedelta(minutes=5), timedelta(minutes=30))


class NotRead(Exception):
    """The provider failed."""


# A transcript that is only a sample is not their story, so nothing is made from it.
READY = (
    "m.state = 'ready' AND trim(coalesce(m.transcript, m.text)) != ''"
    " AND NOT (m.kind = 'voice' AND m.source = 'fake')"
)


# Not read by the engine in use, and not given up on.
_LEFT = (
    " FROM memory m JOIN grp g ON g.id = m.group_id"
    " JOIN ask_agree y ON y.user_id = m.author_id AND y.yes = 1"
    " LEFT JOIN ask_done d ON d.memory_id = m.id"
    f" WHERE {READY} AND coalesce(d.engine, '') NOT IN (?, 'sample')"
    f" AND coalesce(d.tries, 0) <= {len(AGAIN)}"
)


def waiting(conn: Conn, group_id: str, ids) -> int:
    """How many of these echoes are still to be read. Ask only about ones the person may see:
    a count of the rest would tell them that there are others."""
    rows = conn.execute("SELECT m.id" + _LEFT + " AND m.group_id = ?", (ask.engine(), group_id))
    return sum(row["id"] in ids for row in rows)


def _due(conn: Conn, world_id: str | None) -> list[tuple[str, int]]:
    rows = conn.execute(
        "SELECT m.id, coalesce(d.n, 0) AS n"
        + _LEFT
        + " AND g.world_id IS ? AND coalesce(d.retry_at, '') <= ?"
        " ORDER BY m.created_at DESC, m.rowid DESC LIMIT 40",
        (ask.engine(), world_id, clock.iso(clock.real_now())),
    )
    return [(row["id"], row["n"]) for row in rows]


async def _let_questions_go_first() -> None:
    """The provider counts calls a minute for the whole app. Someone waiting for an answer
    matters more than a map that is a little later."""
    for _ in range(100):
        if not agent.answering:
            return
        await asyncio.sleep(0.2)


async def read_all(world_id: str | None = None) -> None:
    """Every echo that is due, a few at a time, until none is left."""
    gate = asyncio.Semaphore(AT_ONCE)

    async def one(id: str, n: int) -> None:
        async with gate:
            await _let_questions_go_first()
            conn = db.connect()
            try:
                await read(conn, id, n)
            except Exception as error:
                # No detail: an error's text could carry people's words.
                log.warning("echo not read: %s", type(error).__name__)
                _failed(conn, id, n)
            finally:
                conn.close()

    while True:
        with db.read() as conn:
            due = _due(conn, world_id)
        if not due:
            return
        await asyncio.gather(*(one(id, n) for id, n in due))


def _failed(conn: Conn, id: str, n: int) -> None:
    """Always leaves a mark, or the same echo would be due again at once, for ever."""
    with conn.tx():
        conn.execute(
            "INSERT OR IGNORE INTO ask_done(memory_id) SELECT id FROM memory WHERE id = ?", (id,)
        )
        row = conn.execute("SELECT n, tries FROM ask_done WHERE memory_id = ?", (id,)).fetchone()
        if row is None or row["n"] != n:
            return
        wait = AGAIN[min(row["tries"], len(AGAIN) - 1)]
        conn.execute(
            "UPDATE ask_done SET tries = tries + 1, retry_at = ? WHERE memory_id = ?",
            (clock.iso(clock.real_now() + wait), id),
        )


_reading: dict[str | None, asyncio.Task] = {}


async def start(conn: Conn, now) -> list:
    """The scheduler's look: start reading if something is due and nobody is at it."""
    world_id = conn.world_id
    task = _reading.get(world_id)
    loop = asyncio.get_running_loop()
    busy = task is not None and not task.done() and task.get_loop() is loop
    if not busy and _due(conn, world_id):
        task = loop.create_task(read_all(world_id))
        _reading[world_id] = task
        task.add_done_callback(lambda done: _reading.pop(world_id, None))
    return []


async def _nothing(conn: Conn, payload: dict) -> None:
    """No job is ever planned."""


async def read(conn: Conn, id: str, n: int) -> None:
    with conn.tx():  # from here on a change of words moves `n`
        conn.execute(
            "INSERT OR IGNORE INTO ask_done(memory_id) SELECT id FROM memory WHERE id = ?", (id,)
        )
    memory = conn.execute(
        "SELECT m.*, d.n, u.name, u.handle, u.world_id FROM memory m"
        " JOIN ask_agree y ON y.user_id = m.author_id AND y.yes = 1"
        " JOIN ask_done d ON d.memory_id = m.id JOIN app_user u ON u.id = m.author_id"
        " WHERE m.id = ?",
        (id,),
    ).fetchone()
    if memory is None or memory["n"] != n:
        return  # gone, or changed: the new words are due by themselves
    text = memory["transcript"] or memory["text"]
    ctx = ai.Ctx("ask", memory["author_id"], memory["world_id"])

    ready = by_hand.found(text) if memory["world_id"] else None
    engine = "sample" if ready else ask.engine()
    if ready:
        found, source = ready, "fake"
    else:
        above = None
        if memory["reply_to"]:
            row = conn.execute(
                "SELECT m.text, m.transcript, u.name, u.handle FROM memory m"
                " JOIN app_user u ON u.id = m.author_id"
                " JOIN ask_agree y ON y.user_id = m.author_id AND y.yes = 1 WHERE m.id = ?",
                (memory["reply_to"],),
            ).fetchone()
            above = row and {
                "by": row["name"] or row["handle"],
                "words": row["transcript"] or row["text"],
            }
        family = [
            row["name"] or row["handle"]
            for row in conn.execute(
                "SELECT id, name, handle FROM app_user WHERE id IN (SELECT user_id FROM member"
                " WHERE group_id = ? AND left_at IS NULL AND removed = 0) ORDER BY name",
                (memory["group_id"],),
            )
            if row["id"] not in policy.hidden(conn, memory["author_id"])
        ]
        speaker = memory["name"] or memory["handle"]
        result = await ask.facts(text, memory["lang"], speaker, family, above, ctx)
        if result.value is None:
            raise NotRead
        found, source = result.value, result.source

    about = " ".join(filter(None, (memory["title"], memory["question"], text)))
    vector = await ask.embed([about], False, ctx)

    with conn.tx():
        now = conn.execute("SELECT n FROM ask_done WHERE memory_id = ?", (id,)).fetchone()
        if now is None or now["n"] != n:
            return
        graph.save(conn, memory, found)
        if vector.value:
            model = ask.EMBED_MODEL if vector.source == "sarvam" else "fake"
            conn.execute(
                "INSERT OR REPLACE INTO ask_vector(memory_id, model, vector) VALUES (?, ?, ?)",
                (id, model, vector.value[0]),
            )
        conn.execute(
            "UPDATE ask_done SET engine = ?, source = ?, tries = 0, retry_at = NULL"
            " WHERE memory_id = ?",
            (engine, source, id),
        )


jobs = [Job("ask", start, _nothing)]

"""Reads echoes in the background and puts them on the map, one job for each echo.

A job is planned for every echo that has not been read by the current engine: a new one, one
whose words changed (a trigger in schema.py sees to that), and every one again when the real
AI is switched on. So no other feature needs to call this one.
"""

from __future__ import annotations

from koodu import ai, policy
from koodu.ai import ask
from koodu.db import Conn
from koodu.features.ask import graph, sample
from koodu.scheduler import Job

AT_ONCE = 20  # echoes planned in one pass


class NotRead(Exception):
    """The provider failed; the scheduler tries again later."""


# A transcript that is only a sample is not their story, so nothing is made from it.
READY = (
    "m.state = 'ready' AND trim(coalesce(m.transcript, m.text)) != ''"
    " AND NOT (m.kind = 'voice' AND m.source = 'fake')"
)


def waiting(conn: Conn, group_id: str, ids) -> int:
    """How many of these echoes are still to be read. Ask only about ones the person may see:
    a count of the rest would tell them that there are others."""
    rows = conn.execute(
        "SELECT m.id FROM memory m LEFT JOIN ask_done d ON d.memory_id = m.id"
        f" WHERE m.group_id = ? AND {READY} AND coalesce(d.engine, '') NOT IN (?, 'sample')",
        (group_id, ask.engine()),
    )
    return sum(row["id"] in ids for row in rows)


def plan(conn: Conn, now) -> list:
    engine = ask.engine()
    rows = conn.execute(
        "SELECT m.id, coalesce(d.n, 0) AS n FROM memory m JOIN grp g ON g.id = m.group_id"
        f" LEFT JOIN ask_done d ON d.memory_id = m.id WHERE g.world_id IS ? AND {READY}"
        " AND coalesce(d.engine, '') NOT IN (?, 'sample')"
        " AND NOT EXISTS (SELECT 1 FROM job j"
        " WHERE j.key = 'ask:' || m.id || ':' || coalesce(d.n, 0) || ':' || ?)"
        " ORDER BY m.created_at DESC LIMIT ?",
        (conn.world_id, engine, engine, AT_ONCE),
    ).fetchall()
    return [
        (f"ask:{row['id']}:{row['n']}:{engine}", now, {"memory": row["id"], "n": row["n"]})
        for row in rows
    ]


async def run(conn: Conn, payload: dict) -> None:
    id = payload["memory"]
    with conn.tx():  # from here on a change of words moves `n`
        conn.execute(
            "INSERT OR IGNORE INTO ask_done(memory_id) SELECT id FROM memory WHERE id = ?", (id,)
        )
    memory = conn.execute(
        "SELECT m.*, d.n, u.name, u.handle, u.world_id FROM memory m"
        " JOIN ask_done d ON d.memory_id = m.id JOIN app_user u ON u.id = m.author_id"
        " WHERE m.id = ?",
        (id,),
    ).fetchone()
    if memory is None or memory["n"] != payload["n"]:
        return  # gone, or changed: a new job is planned for the new words
    text = memory["transcript"] or memory["text"]
    ctx = ai.Ctx("ask", memory["author_id"], memory["world_id"])

    ready = sample.found(text) if memory["world_id"] else None
    engine = "sample" if ready else ask.engine()
    if ready:
        found, source = ready, "fake"
    else:
        above = None
        if memory["reply_to"]:
            row = conn.execute(
                "SELECT m.text, m.transcript, u.name, u.handle FROM memory m"
                " JOIN app_user u ON u.id = m.author_id WHERE m.id = ?",
                (memory["reply_to"],),
            ).fetchone()
            above = {"by": row["name"] or row["handle"], "words": row["transcript"] or row["text"]}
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
        if now is None or now["n"] != payload["n"]:
            return
        graph.save(conn, memory, found)
        if vector.value:
            model = ask.EMBED_MODEL if vector.source == "sarvam" else "fake"
            conn.execute(
                "INSERT OR REPLACE INTO ask_vector(memory_id, model, vector) VALUES (?, ?, ?)",
                (id, model, vector.value[0]),
            )
        conn.execute(
            "UPDATE ask_done SET engine = ?, source = ? WHERE memory_id = ?", (engine, source, id)
        )


jobs = [Job("ask", plan, run)]

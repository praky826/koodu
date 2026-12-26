"""One-minute tick with jobs kept in the database (CONTRACTS 8).

A feature exports `jobs = [Job(kind, plan, run)]`.

* plan(db, now) -> [(key, run_at, payload)]  runs outside a transaction. `db.world_id`
  says which world this pass is for (None is the real one) and `now` is that world's
  time: return only rows of that world. Keys are inserted or ignored.
* run(db, payload) may be a plain function or async. `db` is not in a transaction:
  write inside `with db.tx():`, and never hold one across a network call.
"""

from __future__ import annotations

import asyncio
import inspect
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import datetime, timedelta

from koodu import clock, db

log = logging.getLogger("koodu.scheduler")

TICK_S = 60
RETRIES = 3
BACKOFF_S = (60, 120, 240)


@dataclass(frozen=True)
class Job:
    kind: str
    plan: Callable
    run: Callable
    retry: bool = True  # anything that dials must say False


_jobs: dict[str, Job] = {}
_wakes: set[datetime] = set()
_loop: asyncio.AbstractEventLoop | None = None
_poke: asyncio.Event | None = None


def register(jobs) -> None:
    for job in jobs:
        _jobs[job.kind] = job


def wake(at: datetime) -> None:
    """One extra tick at that time."""
    _wakes.add(at)
    if _loop and _poke:
        try:
            _loop.call_soon_threadsafe(_poke.set)
        except RuntimeError:
            pass


def recover() -> None:
    """A job still marked running was cut off by a crash. Never re-run one that dials."""
    with db.write() as conn:
        for row in conn.execute("SELECT key, kind FROM job WHERE state = 'running'").fetchall():
            job = _jobs.get(row["kind"])
            state = "pending" if job and job.retry else "failed"
            conn.execute("UPDATE job SET state = ? WHERE key = ?", (state, row["key"]))


async def _call(fn, *args):
    if inspect.iscoroutinefunction(fn):
        return await fn(*args)
    return await asyncio.to_thread(fn, *args)


async def tick(world_id: str | None = None) -> None:
    """One pass for one world (None is the real world)."""
    conn = db.connect()
    conn.world_id = world_id
    try:
        now = clock.now(world_id)
        for job in list(_jobs.values()):
            try:
                planned = await _call(job.plan, conn, now)
            except Exception:
                log.exception("plan failed kind=%s", job.kind)
                continue
            if not planned:
                continue
            with conn.tx():
                for key, run_at, payload in planned:
                    # A sandbox can be cleaned away while this pass over it is still running.
                    conn.execute(
                        "INSERT OR IGNORE INTO job(key, kind, world_id, run_at, payload_json)"
                        " SELECT ?1, ?2, ?3, ?4, ?5 WHERE ?3 IS NULL"
                        " OR EXISTS (SELECT 1 FROM world WHERE id = ?3)",
                        (key, job.kind, world_id, clock.iso(run_at), json.dumps(payload)),
                    )
        await _run_due(conn, world_id)
    finally:
        conn.close()


async def _run_due(conn: db.Conn, world_id: str | None) -> None:
    due = conn.execute(
        "SELECT key, kind, tries, payload_json FROM job"
        " WHERE state = 'pending' AND world_id IS ? AND run_at <= ? ORDER BY run_at, key",
        (world_id, clock.iso(clock.now(world_id))),
    ).fetchall()
    for row in due:
        job = _jobs.get(row["kind"])
        if job is None:
            continue
        with conn.tx():
            claimed = conn.execute(
                "UPDATE job SET state = 'running', tries = tries + 1"
                " WHERE key = ? AND state = 'pending'",
                (row["key"],),
            ).rowcount
        if not claimed:
            continue
        try:
            await _call(job.run, conn, json.loads(row["payload_json"]))
        except Exception:
            log.exception("job failed kind=%s", job.kind)
            _failed(conn, world_id, job, row)
        else:
            with conn.tx():
                conn.execute("UPDATE job SET state = 'done' WHERE key = ?", (row["key"],))


def _failed(conn: db.Conn, world_id, job: Job, row) -> None:
    tries = row["tries"] + 1
    with conn.tx():
        if job.retry and tries <= RETRIES:
            again = clock.now(world_id) + timedelta(seconds=BACKOFF_S[tries - 1])
            conn.execute(
                "UPDATE job SET state = 'pending', run_at = ? WHERE key = ?",
                (clock.iso(again), row["key"]),
            )
        else:
            conn.execute("UPDATE job SET state = 'failed' WHERE key = ?", (row["key"],))


async def tick_all() -> None:
    """The real world, then every sandbox."""
    with db.read() as conn:
        worlds = [row["id"] for row in conn.execute("SELECT id FROM world")]
    for world_id in [None, *worlds]:
        await tick(world_id)


async def run(stop: asyncio.Event) -> None:
    """The background loop. Setting `stop` lets a pass that is running finish first."""
    global _loop, _poke
    _loop, _poke = asyncio.get_running_loop(), asyncio.Event()
    try:
        while not stop.is_set():
            _poke.clear()
            now = clock.real_now()
            _wakes.difference_update({at for at in _wakes if at <= now})
            try:
                await tick_all()
            except Exception:
                log.exception("tick failed")
            if stop.is_set():
                break
            waits = [(at - clock.real_now()).total_seconds() for at in list(_wakes)]
            delay = max(0.05, min([TICK_S, *waits]))
            tasks = [asyncio.create_task(stop.wait()), asyncio.create_task(_poke.wait())]
            await asyncio.wait(tasks, timeout=delay, return_when=asyncio.FIRST_COMPLETED)
            for task in tasks:
                task.cancel()
    finally:
        _loop = _poke = None

"""Sample people do their part on every tick; sandboxes are removed after 48 hours."""

from __future__ import annotations

import logging

from koodu import clock, config, db
from koodu.db import Conn
from koodu.features.demo import people, sample
from koodu.scheduler import Job

log = logging.getLogger("koodu.demo")


async def plan_people(db: Conn, now):
    """Like the calls presence pass, it does the work here and plans no job: job rows
    would stay behind as a record of when calls ran."""
    if db.world_id is not None:
        await people.act(db.world_id)
    return []


def run_people(db: Conn, payload: dict) -> None:
    """Never called: `plan_people` returns nothing."""


def plan_clean(db: Conn, now):
    if db.world_id is not None:  # one pass covers every sandbox
        return []
    local = now.astimezone(sample.ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:demo:{local.date()}", due, {})]


def forget(world_id: str) -> None:
    """Picture and voice files first, then the world: every row reachable from it goes with it."""
    with db.read() as conn:
        files = conn.execute(
            "SELECT p.file FROM photo p JOIN app_user u ON u.id = p.owner_id"
            " WHERE u.world_id = ? AND p.file IS NOT NULL"
            " UNION ALL SELECT v.file FROM photo_voice v JOIN photo p ON p.id = v.photo_id"
            " JOIN app_user u ON u.id = p.owner_id WHERE u.world_id = ?"
            " UNION ALL SELECT t.file FROM voice_take t JOIN voice_note n ON n.id = t.note_id"
            " JOIN app_user u ON u.id = n.author_id WHERE u.world_id = ?"
            " UNION ALL SELECT f.file FROM media_file f JOIN app_user u ON u.id = f.owner_id"
            " WHERE u.world_id = ?",
            (world_id,) * 4,
        ).fetchall()
    for row in files:
        (config.settings().data / row["file"]).unlink(missing_ok=True)
    with db.write() as conn:
        conn.execute("DELETE FROM world WHERE id = ?", (world_id,))


def run_clean(conn: Conn, payload: dict) -> None:
    gone = conn.execute(
        "SELECT id FROM world WHERE expires_at <= ?", (clock.iso(clock.now()),)
    ).fetchall()
    for row in gone:
        forget(row["id"])


jobs = [
    Job("demo_people", plan_people, run_people),
    Job("clean_demo", plan_clean, run_clean),
]

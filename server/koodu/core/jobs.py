"""The foundation's own clean-up: expired sessions, old rate rows, week-old audio and
translations (CONTRACTS 8). Each feature cleans what it owns."""

from __future__ import annotations

from datetime import timedelta
from zoneinfo import ZoneInfo

from koodu import clock, config, limits, media
from koodu.scheduler import Job

ZONE = ZoneInfo("Asia/Kolkata")
CACHED_KINDS = ("translate_user", "wrapped_audio")


def plan(db, now):
    if db.world_id is not None:
        return []
    local = now.astimezone(ZONE)
    due = local.replace(hour=3, minute=0, second=0, microsecond=0)
    return [(f"clean:core:{local.date()}", due, {})]


def sweep_kept(db) -> None:
    """Pictures and sound that nothing points at any more, such as after a group ended."""
    with db.tx():
        db.execute("DELETE FROM moment WHERE id NOT IN (SELECT moment_id FROM moment_group)")
        gone = db.execute(
            "SELECT file FROM media_file WHERE file NOT IN (SELECT file FROM moment"
            " UNION SELECT voice_file FROM moment WHERE voice_file IS NOT NULL"
            " UNION SELECT file FROM memory WHERE file IS NOT NULL UNION SELECT file FROM game"
            " UNION SELECT file FROM elder_voice)"
        ).fetchall()
        media.drop(db, *(row["file"] for row in gone))


def run(db, payload):
    sweep_kept(db)
    data = config.settings().data.resolve()
    old = clock.iso(clock.now() - timedelta(days=7))
    with db.tx():
        db.execute("DELETE FROM session WHERE expires_at <= ?", (clock.iso(clock.now()),))
        limits.forget_old(db)
        marks = ",".join("?" * len(CACHED_KINDS))
        rows = db.execute(
            f"SELECT value_or_file FROM ai_cache WHERE kind IN ({marks}) AND created_at < ?",
            (*CACHED_KINDS, old),
        ).fetchall()
        db.execute(
            f"DELETE FROM ai_cache WHERE kind IN ({marks}) AND created_at < ?", (*CACHED_KINDS, old)
        )
    for row in rows:  # audio entries hold a path inside KOODU_DATA
        value = row["value_or_file"] or ""
        if len(value) > 255 or "\n" in value or not value.endswith((".mp3", ".wav", ".ogg")):
            continue
        path = (data / value).resolve()
        if path.is_relative_to(data):
            path.unlink(missing_ok=True)


jobs = [Job("clean_core", plan, run)]

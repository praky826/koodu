"""What goes when a person leaves a group, or deletes their account.

Everything here runs inside one write transaction of the caller. Files are unlinked
before it commits, so a row is never gone while its file stays: if something fails after
that, the rows are still there and the same request finishes the job.
"""

from __future__ import annotations

import json

from koodu import clock, config, policy, stream
from koodu.db import Conn
from koodu.features.calls import pair

# Cached without an owner, so all of it goes (the foundation's clean-up lists the same).
UNOWNED_CACHE = ("translate_user", "wrapped_audio")


def groups_of(conn: Conn, user_id: str) -> list[str]:
    rows = conn.execute(
        "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL AND removed = 0",
        (user_id,),
    )
    return [row["group_id"] for row in rows]


def drop_snap_pushes(conn: Conn, user_id: str, sender_id: str) -> None:
    """Forget a not-yet-sent "snap from them" push."""
    conn.execute(
        "DELETE FROM push_item WHERE user_id = ? AND state = 'queued' AND dedupe IN"
        " (SELECT 'snap:' || id FROM photo WHERE owner_id = ?)",
        (user_id, sender_id),
    )


def _leave_call(conn: Conn, group_id: str, user_id: str) -> None:
    """Out of a call that is on now. An empty call ends."""
    conn.execute(
        "DELETE FROM live_presence WHERE group_id = ? AND user_id = ?", (group_id, user_id)
    )
    anyone = conn.execute("SELECT 1 FROM live_presence WHERE group_id = ?", (group_id,)).fetchone()
    if not anyone:
        if conn.execute("DELETE FROM live_call WHERE group_id = ?", (group_id,)).rowcount:
            stream.hint(policy.active_members(conn, group_id), "call_end", group_id)


def _end_group(conn: Conn, group_id: str) -> None:
    """Nobody is left: the group goes, with its plant, messages and grandparent."""
    conn.execute("DELETE FROM grp WHERE id = ?", (group_id,))


def _pass_on_creator(conn: Conn, group_id: str, leaving: str) -> None:
    """If the creator goes, whoever has been in the group longest takes over (R27).
    Call it once they are no longer an active member."""
    conn.execute(
        "UPDATE grp SET creator_id = (SELECT user_id FROM member"
        "  WHERE group_id = grp.id AND left_at IS NULL AND removed = 0"
        "  ORDER BY joined_at, rowid LIMIT 1)"
        " WHERE id = ? AND creator_id = ?",
        (group_id, leaving),
    )


def depart(conn: Conn, group_id: str, user_id: str, *, removed: bool) -> None:
    """Leave, or be removed. Nothing is recorded or pushed to anyone."""
    conn.execute(
        "UPDATE member SET left_at = ?, removed = ? WHERE group_id = ? AND user_id = ?",
        (_now(conn, group_id), int(removed), group_id, user_id),
    )
    remaining = policy.active_members(conn, group_id)

    # Photos of this group that no other group of theirs brings them.
    conn.execute(
        "DELETE FROM photo_view WHERE viewer_id = ? AND photo_id IN"
        " (SELECT photo_id FROM photo_group WHERE group_id = ?) AND photo_id NOT IN"
        " (SELECT pg.photo_id FROM photo_group pg JOIN member m ON m.group_id = pg.group_id"
        "  WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0)",
        (user_id, group_id, user_id),
    )

    # Stories are for people you share a group with (R15), though fixed at posting.
    # Voice notes are kept only between such people too.
    still = set()
    for other_group in groups_of(conn, user_id):
        still |= policy.active_members(conn, other_group)
    lost = {
        row["other"]
        for row in conn.execute(
            "SELECT viewer_id AS other FROM story_delivery WHERE author_id = ?"
            " UNION SELECT author_id FROM story_delivery WHERE viewer_id = ?"
            " UNION SELECT t.viewer_id FROM voice_to t JOIN voice_note n ON n.id = t.note_id"
            " WHERE n.author_id = ?"
            " UNION SELECT n.author_id FROM voice_to t JOIN voice_note n ON n.id = t.note_id"
            " WHERE t.viewer_id = ?",
            (user_id,) * 4,
        )
    } - still
    for other in lost:
        conn.execute(
            "DELETE FROM story_delivery WHERE (author_id = ? AND viewer_id = ?)"
            " OR (author_id = ? AND viewer_id = ?)",
            (user_id, other, other, user_id),
        )
        conn.execute(
            "DELETE FROM voice_to WHERE (viewer_id = ? AND note_id IN"
            "  (SELECT id FROM voice_note WHERE author_id = ?))"
            " OR (viewer_id = ? AND note_id IN (SELECT id FROM voice_note WHERE author_id = ?))",
            (other, user_id, user_id, other),
        )

    # Links they made stop working, and nothing of this group is pushed to them.
    conn.execute(
        "UPDATE invite SET revoked = 1 WHERE group_id = ? AND created_by = ?", (group_id, user_id)
    )
    conn.execute(
        "DELETE FROM push_item WHERE user_id = ? AND group_id = ? AND state = 'queued'",
        (user_id, group_id),
    )
    pref = conn.execute("SELECT prefs_json FROM push_pref WHERE user_id = ?", (user_id,)).fetchone()
    if pref:
        prefs = json.loads(pref["prefs_json"])
        if group_id in prefs.get("muted_groups", []):
            prefs["muted_groups"].remove(group_id)
            conn.execute(
                "UPDATE push_pref SET prefs_json = ? WHERE user_id = ?",
                (json.dumps(prefs), user_id),
            )

    _leave_call(conn, group_id, user_id)
    pair.end_barred(conn, user_id)
    if remaining:
        _pass_on_creator(conn, group_id, user_id)
        stream.hint(remaining, "snaps", group_id)
        stream.hint(remaining, "wrapped", group_id)
    else:
        _end_group(conn, group_id)
    stream.hint(remaining | {user_id}, "plant", group_id)
    stream.hint({user_id}, "pile")


def _now(conn: Conn, group_id: str) -> str:
    world = conn.execute("SELECT world_id FROM grp WHERE id = ?", (group_id,)).fetchone()
    return clock.iso(clock.now(world["world_id"]))


# --- deleting an account ----------------------------------------------------------------


def _strip_wrapped(conn: Conn, user_id: str, photos: set[str]) -> None:
    def theirs(item: dict) -> bool:
        return item.get("owner_id") == user_id or item.get("photo_id") in photos

    for row in conn.execute("SELECT group_id, week_start, slides_json FROM wrapped").fetchall():
        slides = json.loads(row["slides_json"])
        kept = []
        for slide in slides:
            if theirs(slide):
                continue
            if "rows" in slide:
                slide = slide | {"rows": [r for r in slide["rows"] if not theirs(r)]}
            kept.append(slide)
        if kept != slides:
            conn.execute(
                "UPDATE wrapped SET slides_json = ? WHERE group_id = ? AND week_start = ?",
                (json.dumps(kept), row["group_id"], row["week_start"]),
            )


def _strip_pushes(conn: Conn, user_id: str, names: set[str], photos: set[str]) -> None:
    """Other people's push rows that name them or point at their photos. Sent ones stay
    for the daily limit, without the name; unsent ones go."""
    dedupes = {f"snap:{photo}" for photo in photos}
    # A name alone is not a person: only look at those who were in a group with them.
    near = {
        row["user_id"]
        for row in conn.execute(
            "SELECT b.user_id FROM member a JOIN member b ON b.group_id = a.group_id"
            " WHERE a.user_id = ? AND b.user_id != ?",
            (user_id, user_id),
        )
    }
    rows = conn.execute(
        "SELECT id, user_id, state, vars_json, dedupe FROM push_item WHERE user_id != ?",
        (user_id,),
    ).fetchall()
    for row in rows:
        values = json.loads(row["vars_json"])
        named = row["user_id"] in near and values.get("name") in names
        joined = (row["dedupe"] or "").startswith("joined:")
        pointed = row["dedupe"] in dedupes or (joined and row["dedupe"].endswith(f":{user_id}"))
        if not (named or pointed):
            continue
        if row["state"] == "queued":
            conn.execute("DELETE FROM push_item WHERE id = ?", (row["id"],))
            continue
        values.pop("name", None)
        conn.execute(
            "UPDATE push_item SET vars_json = ?, dedupe = ? WHERE id = ?",
            (json.dumps(values, ensure_ascii=False), None if pointed else row["dedupe"], row["id"]),
        )


def _unlink(files: list[str]) -> None:
    data = config.settings().data.resolve()
    for file in files:
        path = (data / file).resolve()
        if path.is_relative_to(data):
            path.unlink(missing_ok=True)


def _voice_files(conn: Conn, user_id: str) -> list[str]:
    """Delete their voice notes and the replies sent to them; give back every voice file
    of theirs, those on photos too."""
    # A reply goes to one person only. `reply_to` is empty once that note was deleted.
    notes = [
        row["id"]
        for row in conn.execute(
            "SELECT id FROM voice_note n WHERE author_id = ? OR ((title = 'Reply' OR reply_to IN"
            " (SELECT id FROM voice_note WHERE author_id = ?))"
            " AND EXISTS (SELECT 1 FROM voice_to WHERE note_id = n.id AND viewer_id = ?)"
            " AND NOT EXISTS (SELECT 1 FROM voice_to WHERE note_id = n.id AND viewer_id != ?))",
            (user_id,) * 4,
        )
    ]
    files = [
        row["file"]
        for row in conn.execute(
            "SELECT v.file FROM photo_voice v JOIN photo p ON p.id = v.photo_id"
            " WHERE p.owner_id = ?",
            (user_id,),
        )
    ]
    for note in notes:
        files += [
            row["file"]
            for row in conn.execute("SELECT file FROM voice_take WHERE note_id = ?", (note,))
        ]
    for note in notes:
        conn.execute("DELETE FROM voice_note WHERE id = ?", (note,))
    return files


def delete_account(conn: Conn, user_id: str) -> None:
    """Every row and file of this person. The plant's drops stay: they name nobody."""
    conn.execute("PRAGMA secure_delete = ON")  # wipe the bytes, not just the index
    me = conn.execute("SELECT name, handle FROM app_user WHERE id = ?", (user_id,)).fetchone()
    mine = conn.execute("SELECT id, file FROM photo WHERE owner_id = ?", (user_id,)).fetchall()
    photos = {row["id"] for row in mine}
    groups = groups_of(conn, user_id)

    voices = _voice_files(conn, user_id)
    voices += [
        row["file"]
        for row in conn.execute("SELECT file FROM media_file WHERE owner_id = ?", (user_id,))
    ]
    # Voice replies to their memories go with those memories, whoever recorded them.
    replies = [
        row["file"]
        for row in conn.execute(
            "SELECT r.file FROM memory r JOIN memory m ON m.id = r.reply_to"
            " WHERE m.author_id = ? AND r.author_id != ? AND r.file IS NOT NULL",
            (user_id, user_id),
        )
    ]
    conn.executemany("DELETE FROM media_file WHERE file = ?", [(f,) for f in replies])
    voices += replies
    pair.forget(conn, user_id)
    _strip_wrapped(conn, user_id, photos)
    _strip_pushes(conn, user_id, {me["name"], me["handle"]} - {""}, photos)

    # Reports about them or what they wrote. Their own reports go with the account.
    conn.execute(
        "DELETE FROM report WHERE (kind = 'person' AND ref_id = ?)"
        " OR (kind = 'photo' AND ref_id IN (SELECT id FROM photo WHERE owner_id = ?))"
        " OR (kind = 'story' AND ref_id IN (SELECT id FROM story WHERE author_id = ?))"
        " OR (kind = 'reply' AND ref_id IN"
        "     (SELECT id FROM reply WHERE sender_id = ? OR recipient_id = ?))",
        (user_id,) * 5,
    )
    for photo in photos:
        conn.execute("UPDATE event SET ref_id = NULL WHERE ref_id = ?", (photo,))
        conn.execute("DELETE FROM job WHERE key = ?", (f"photo:{photo}",))

    marks = ",".join("?" * len(UNOWNED_CACHE))
    cached = conn.execute(
        f"SELECT value_or_file FROM ai_cache WHERE kind IN ({marks})", UNOWNED_CACHE
    ).fetchall()
    conn.execute(f"DELETE FROM ai_cache WHERE kind IN ({marks})", UNOWNED_CACHE)

    for group_id in groups:
        # Koodu's captions may quote them; what is left is written again when next opened.
        conn.execute("DELETE FROM wrap_story WHERE group_id = ?", (group_id,))
        conn.execute(
            "UPDATE member SET left_at = ? WHERE group_id = ? AND user_id = ?",
            (_now(conn, group_id), group_id, user_id),
        )
        remaining = policy.active_members(conn, group_id)
        _leave_call(conn, group_id, user_id)
        if not remaining:
            _end_group(conn, group_id)
            continue
        _pass_on_creator(conn, group_id, user_id)
        for hint in ("plant", "snaps", "wrapped", "elder"):
            stream.hint(remaining, hint, group_id)
        stream.hint(remaining, "pile")
        stream.hint(remaining, "inbox")

    # Everything that points at the row goes, or forgets them, through the schema.
    conn.execute("DELETE FROM app_user WHERE id = ?", (user_id,))

    # Last, so that a failure above leaves every file in place.
    files = [row["file"] for row in mine if row["file"]] + voices
    files += [
        value
        for row in cached
        if (value := row["value_or_file"] or "").endswith((".mp3", ".wav", ".ogg"))
        and "\n" not in value
        and len(value) <= 255
    ]
    _unlink(files)

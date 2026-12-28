"""Every call, in every mode, ends here (CONTRACTS 7).

States: created -> dialing -> placed -> done | no_answer | failed | unknown. The last
four are final and are never left, except unknown -> done.

Nothing about how a call went is ever shown to anyone.
"""

from __future__ import annotations

import logging
import math
from dataclasses import dataclass

from koodu import clock, db, events, media, notify_queue, policy, stream, tulsi
from koodu.ai import spend
from koodu.db import Conn
from koodu.features.elder import store
from koodu.ids import new_id

log = logging.getLogger("koodu.elder")

MESSAGE_MAX = 500
TIME_MAX = 200
RUPEE = spend.RUPEE
PER_MINUTE = RUPEE * 7 // 2  # per started minute
PER_HALF = RUPEE // 5  # and per 30 seconds (SPEC Budget)


@dataclass(frozen=True)
class Outcome:
    connected: bool = False
    consent_given: bool = False
    heard_news: bool = False
    message: str = ""
    message_confirmed: bool = False
    wants_call: bool = False
    stop: bool = False
    duration_s: float = 0
    message_lang: str = ""
    call_time: str = ""  # their words, never turned into a clock time
    call_who: str = ""  # whom they asked for by name: a user id, read back and agreed to
    voice_file: str = ""  # their message in their own voice, already in `kept/`


def cost(seconds: float) -> int:
    seconds = max(seconds, 0)
    return math.ceil(seconds / 60) * PER_MINUTE + math.ceil(seconds / 30) * PER_HALF


def keep_hold(conn: Conn, call_id: str, hold: str, world_id: str | None) -> None:
    """Remember the money held for a call, so a restart can still settle it."""
    conn.execute(
        "INSERT INTO job(key, kind, world_id, run_at, state, payload_json)"
        " VALUES (?, 'elder_hold', ?, ?, 'done', json_object('hold', ?))",
        (f"elderhold:{call_id}", world_id, clock.iso(clock.now(world_id)), hold),
    )


def settle_hold(conn: Conn, call_id: str, micro_inr: int) -> None:
    row = conn.execute(
        "SELECT json_extract(payload_json, '$.hold') AS hold FROM job WHERE key = ?",
        (f"elderhold:{call_id}",),
    ).fetchone()
    if row:
        spend.settle(row["hold"], micro_inr)
        conn.execute("DELETE FROM job WHERE key = ?", (f"elderhold:{call_id}",))


def stop_calls(conn: Conn, elder_id: str, consent: str) -> None:
    """No more calls, and the number is gone."""
    conn.execute(
        "UPDATE elder SET consent = ?, phone_enc = NULL, phone_hash = NULL WHERE id = ?",
        (consent, elder_id),
    )


def _finish(conn: Conn, call_id: str, state: str, world_id: str | None) -> None:
    conn.execute(
        "UPDATE elder_call SET state = ?, final_at = ? WHERE id = ?",
        (state, clock.iso(clock.now(world_id)), call_id),
    )


def _post_message(conn: Conn, elder, group, call, outcome: Outcome) -> bool:
    text = outcome.message.strip()[:MESSAGE_MAX]
    if not (text and outcome.message_confirmed):
        return False
    note_id = new_id()
    conn.execute(
        "INSERT INTO elder_note(id, group_id, elder_id, text, lang, via_user, created_at)"
        " VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            note_id,
            group["id"],
            elder["id"],
            text,
            outcome.message_lang or elder["lang"],
            call["started_by"] if call["due_on"] is None else None,
            clock.iso(clock.now(group["world_id"])),
        ),
    )
    if outcome.voice_file:
        # It belongs to whoever held the phone, so deleting that account takes the sound too.
        media.own(conn, outcome.voice_file, call["started_by"], "audio/wav")
        conn.execute(
            "INSERT INTO elder_voice(note_id, file) VALUES (?, ?)", (note_id, outcome.voice_file)
        )
    events.record(conn, group["id"], "elder_note", ref_id=note_id)
    tulsi.add(conn, group["id"], None, "elder")
    members = policy.active_members(conn, group["id"])
    notify_queue.push(
        conn,
        "elder_message",
        members,
        group["id"],
        vars={"elder": elder["name"], "group": group["name"]},
        dedupe=f"elder_message:{note_id}",
    )
    stream.hint(members, "snaps", group["id"])
    return True


def _keep_who(conn: Conn, elder, outcome: Outcome) -> None:
    """Whom they asked for, while that is someone of the family. As the time: the latest wins."""
    conn.execute("DELETE FROM elder_call_who WHERE elder_id = ?", (elder["id"],))
    if outcome.call_who in policy.active_members(conn, elder["group_id"]):
        conn.execute(
            "INSERT INTO elder_call_who(elder_id, user_id) VALUES (?, ?)",
            (elder["id"], outcome.call_who),
        )


def _keep_time(conn: Conn, elder, outcome: Outcome) -> None:
    """The latest request's time; an earlier one must not stay beside a new request."""
    conn.execute("DELETE FROM elder_call_time WHERE elder_id = ?", (elder["id"],))
    said = outcome.call_time.strip()[:TIME_MAX]
    if said:
        conn.execute(
            "INSERT INTO elder_call_time(elder_id, said, lang) VALUES (?, ?, ?)",
            (elder["id"], said, outcome.message_lang or elder["lang"]),
        )


def apply_outcome(
    call_id: str, outcome: Outcome, *, failed: bool = False, consent_known: bool = True
) -> bool:
    """`_apply`, and no sound is left behind when the message was not kept."""
    try:
        return _apply(call_id, outcome, failed, consent_known)
    finally:
        if outcome.voice_file:
            with db.read() as conn:
                if not media.owned(conn, outcome.voice_file):
                    media.discard(outcome.voice_file)


def _apply(call_id: str, outcome: Outcome, failed: bool, consent_known: bool) -> bool:
    """In one transaction, only if the call is not final. False when nothing was done.

    `failed` marks a call that could not be placed. `consent_known` is False when we
    only know that a call connected (a lost webhook): consent is then left as it was.
    """
    with db.write() as conn:
        call = conn.execute("SELECT * FROM elder_call WHERE id = ?", (call_id,)).fetchone()
        if call is None:
            return False
        if call["state"] in store.FINAL and not (call["state"] == "unknown" and outcome.connected):
            return False
        elder = conn.execute("SELECT * FROM elder WHERE id = ?", (call["elder_id"],)).fetchone()
        group = conn.execute("SELECT * FROM grp WHERE id = ?", (elder["group_id"],)).fetchone()
        if not outcome.connected:
            _finish(conn, call_id, "failed" if failed else "no_answer", group["world_id"])
            if call["mode"] == "phone":  # an opened web session may be billed: it stays held
                settle_hold(conn, call_id, 0)
            call = conn.execute("SELECT * FROM elder_call WHERE id = ?", (call_id,)).fetchone()
            if store.status(conn, elder, group) == "off":  # asked on three dates
                stream.hint(policy.active_members(conn, group["id"]), "elder", group["id"])
            return True
        _finish(conn, call_id, "done", group["world_id"])
        if call["mode"] == "phone":
            settle_hold(conn, call_id, cost(outcome.duration_s))
        if elder["consent"] in ("no", "stopped"):
            return True
        members = policy.active_members(conn, group["id"])
        stream.hint(members, "elder", group["id"])
        if outcome.stop:
            stop_calls(conn, elder["id"], "stopped")
        elif call["kind"] == "consent" and consent_known and elder["consent"] != "yes":
            if not outcome.consent_given:
                stop_calls(conn, elder["id"], "no")
                return True
            said = "yes" if call["mode"] == "phone" else "app"
            conn.execute("UPDATE elder SET consent = ? WHERE id = ?", (said, elder["id"]))
        if outcome.heard_news:
            conn.execute(
                "UPDATE elder SET news_cursor = max(news_cursor, ?) WHERE id = ?",
                (call["upto_event"], elder["id"]),
            )
        _post_message(conn, elder, group, call, outcome)
        if outcome.wants_call and not outcome.stop:
            _keep_time(conn, elder, outcome)
            _keep_who(conn, elder, outcome)
            conn.execute(
                "UPDATE elder SET wants_call = ? WHERE id = ?",
                (store.newest_event(conn) or -1, elder["id"]),
            )
            notify_queue.push(
                conn,
                "elder_call_me",
                members,
                group["id"],
                vars={"elder": elder["name"], "group": group["name"]},
                dedupe=f"elder_call_me:{call_id}",
            )
    return True

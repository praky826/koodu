"""The grandparent's row, the number kept secret, and what the group may see of it.

A number is stored encrypted, with a keyed hash so one number belongs to one group.
It is never logged and never sent whole to a browser.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import re
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from cryptography.fernet import Fernet, InvalidToken

from koodu import clock, config
from koodu.db import Conn

CALL_AT = time(18, 0)
LAST_AT = time(20, 30)
RETRY_AFTER = timedelta(minutes=45)
CONSENT_DATES = 3  # due dates on which we ask before the card turns off
FINAL = ("done", "no_answer", "failed", "unknown")

_NUMBER = re.compile(r"\+[1-9]\d{9,14}")


def number(text: str) -> str | None:
    """The number as +<country><digits>, or None. Ten digits are taken as Indian."""
    if not re.fullmatch(r"[+\d\s()\-]+", text):
        return None
    found = re.sub(r"[\s()\-]", "", text)
    if re.fullmatch(r"[6-9]\d{9}", found):
        found = "+91" + found
    return found if _NUMBER.fullmatch(found) else None


def _key(purpose: str) -> bytes:
    return hashlib.sha256(f"{purpose}:{config.settings().secret}".encode()).digest()


def encrypt(phone: str) -> str:
    box = Fernet(base64.urlsafe_b64encode(_key("elder-phone")))
    return box.encrypt(phone.encode()).decode()


def decrypt(stored: str) -> str:
    box = Fernet(base64.urlsafe_b64encode(_key("elder-phone")))
    return box.decrypt(stored.encode()).decode()


def phone_hash(phone: str) -> str:
    return hmac.new(_key("elder-hash"), phone.encode(), hashlib.sha256).hexdigest()


def masked(stored: str | None) -> str | None:
    if not stored:
        return None
    try:
        return f"•••••• {decrypt(stored)[-4:]}"
    except InvalidToken:  # a row this server's key did not write
        return None


def newest_event(db: Conn) -> int:
    return db.execute("SELECT COALESCE(MAX(id), 0) FROM event").fetchone()[0]


def hour(db: Conn, elder_id: str) -> int:
    """When the group wants the call: 10 or 19 by choice, else 18."""
    row = db.execute("SELECT hour FROM elder_time WHERE elder_id = ?", (elder_id,)).fetchone()
    return row["hour"] if row else CALL_AT.hour


def set_hour(db: Conn, elder_id: str, chosen: int) -> None:
    db.execute(
        "INSERT INTO elder_time(elder_id, hour) VALUES (?, ?)"
        " ON CONFLICT(elder_id) DO UPDATE SET hour = excluded.hour",
        (elder_id, chosen),
    )


def local(group, moment: datetime) -> datetime:
    return moment.astimezone(ZoneInfo(group["tz"]))


def retry_at(group, call) -> datetime | None:
    """When a first try that nobody took is tried again, or None when it is too late."""
    if call["try"] != 1 or call["state"] != "no_answer" or not call["due_on"]:
        return None
    at = local(group, clock.parse(call["final_at"]) + RETRY_AFTER)
    in_time = at.date().isoformat() == call["due_on"] and at.time() <= LAST_AT
    return at if in_time else None


def _still_asking(db: Conn, elder, group) -> bool:
    if elder["consent_tries"] < CONSENT_DATES:
        return True
    calls = db.execute(
        "SELECT * FROM elder_call WHERE elder_id = ? AND mode = 'phone'", (elder["id"],)
    ).fetchall()
    if any(c["state"] not in FINAL for c in calls):
        return True
    tried_again = {c["due_on"] for c in calls if c["try"] == 2}
    today = local(group, clock.now(group["world_id"])).date().isoformat()
    return any(
        c["due_on"] == today and c["due_on"] not in tried_again and retry_at(group, c)
        for c in calls
    )


def status(db: Conn, elder, group) -> str:
    """asking | on | off. "off" covers no, stopped and never reached.

    consent: pending, yes (said on a phone call), app (said in a play inside the app,
    which permits no phone call), no, stopped.
    """
    consent = elder["consent"]
    if consent in ("no", "stopped"):
        return "off"
    phones = config.settings().voice_mode == "phone"
    if consent == "yes" or (consent == "app" and not phones):
        return "on"
    return "asking" if _still_asking(db, elder, group) else "off"


def call_time(db: Conn, elder_id: str) -> dict | None:
    """{"text", "lang"} as said on the call, or None."""
    row = db.execute(
        "SELECT said AS text, lang FROM elder_call_time WHERE elder_id = ?", (elder_id,)
    ).fetchone()
    return dict(row) if row else None


def call_who(db: Conn, elder_id: str) -> str | None:
    """The user id of whoever they asked for by name, while that person is in the family."""
    row = db.execute(
        "SELECT w.user_id FROM elder_call_who w JOIN elder e ON e.id = w.elder_id"
        " JOIN member m ON m.group_id = e.group_id AND m.user_id = w.user_id"
        " WHERE w.elder_id = ? AND m.left_at IS NULL AND m.removed = 0",
        (elder_id,),
    ).fetchone()
    return row["user_id"] if row else None


def wants_call(db: Conn, elder) -> bool:
    """Until the next counted group call."""
    if not elder["wants_call"]:
        return False
    later = db.execute(
        "SELECT 1 FROM event WHERE group_id = ? AND kind = 'call' AND id > ?",
        (elder["group_id"], elder["wants_call"]),
    ).fetchone()
    return later is None

"""Handles, PINs and sessions. Features use `current_user` as a dependency:

    def route(user: User = Depends(current_user)): ...
"""

from __future__ import annotations

import hashlib
import hmac
import secrets
from dataclasses import dataclass
from datetime import timedelta

from fastapi import Request, Response

from koodu import clock, config, db
from koodu.errors import ApiError
from koodu.ids import digest, token

COOKIE = "koodu_s"
SESSION_DAYS = 180
MAX_FAILS = 5
LOCK_MINUTES = 15
_SCRYPT = {"n": 2**14, "r": 8, "p": 1}


@dataclass(frozen=True)
class User:
    id: str
    world_id: str | None
    handle: str
    name: str
    hobby: str
    lang: str
    voice_lang: str
    tz: str
    setup_done: bool

    @classmethod
    def from_row(cls, row) -> User:
        return cls(
            **{f: row[f] for f in ("id", "world_id", "handle", "name", "hobby", "lang")},
            voice_lang=row["voice_lang"],
            tz=row["tz"],
            setup_done=bool(row["setup_done"]),
        )

    def me(self) -> dict:
        """The `Me` shape. talk_to is never returned."""
        return {
            "id": self.id,
            "handle": self.handle,
            "name": self.name,
            "hobby": self.hobby,
            "lang": self.lang,
            "voice_lang": self.voice_lang,
            "tz": self.tz,
            "is_demo": self.world_id is not None,
            "setup_done": self.setup_done,
        }

    def person(self) -> dict:
        return {"id": self.id, "name": self.name or self.handle}


def hash_pin(pin: str) -> str:
    salt = secrets.token_bytes(16)
    return f"{salt.hex()}${hashlib.scrypt(pin.encode(), salt=salt, **_SCRYPT).hex()}"


def check_pin(pin: str, stored: str) -> bool:
    try:
        salt, expected = stored.split("$")
        actual = hashlib.scrypt(pin.encode(), salt=bytes.fromhex(salt), **_SCRYPT).hex()
    except ValueError:
        return False
    return hmac.compare_digest(actual, expected)


def verify(handle: str, pin: str) -> User:
    """The user for this handle and PIN. Five wrong PINs lock the handle for 15 minutes.

    The attempt is counted before the PIN is checked, so parallel guesses cannot
    get more tries than one after another would.
    """
    with db.write() as conn:
        row = conn.execute("SELECT * FROM app_user WHERE handle = ?", (handle,)).fetchone()
        if row is None:
            raise ApiError(401, "errors.wrong_pin")
        now = clock.now(row["world_id"])
        locked = row["locked_until"]
        if locked and clock.parse(locked) > now:
            raise ApiError(429, "errors.locked")
        fails = (0 if locked else row["fails"]) + 1
        until = (
            clock.iso(now + timedelta(minutes=LOCK_MINUTES)) if fails >= MAX_FAILS else None
        )
        conn.execute(
            "UPDATE app_user SET fails = ?, locked_until = ? WHERE id = ?",
            (fails, until, row["id"]),
        )
    if not check_pin(pin, row["pin_hash"]):
        if fails >= MAX_FAILS:
            raise ApiError(429, "errors.locked")
        raise ApiError(401, "errors.wrong_pin")
    with db.write() as conn:
        conn.execute(
            "UPDATE app_user SET fails = 0, locked_until = NULL WHERE id = ?", (row["id"],)
        )
    return User.from_row(row)


def start_session(response: Response, user_id: str) -> None:
    """Create a session and set its cookie. Also used by the demo sandbox."""
    value = token()
    expires = clock.now() + timedelta(days=SESSION_DAYS)
    with db.write() as conn:
        conn.execute(
            "INSERT INTO session(token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (digest(value), user_id, clock.iso(expires)),
        )
    response.set_cookie(
        COOKIE,
        value,
        max_age=SESSION_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=config.settings().hosted,
        path="/",
    )


def end_session(request: Request, response: Response) -> None:
    value = request.cookies.get(COOKIE)
    if value:
        with db.write() as conn:
            conn.execute("DELETE FROM session WHERE token_hash = ?", (digest(value),))
    response.delete_cookie(COOKIE, path="/")


def optional_user(request: Request) -> User | None:
    value = request.cookies.get(COOKIE)
    if not value:
        return None
    with db.read() as conn:
        row = conn.execute(
            "SELECT u.* FROM session s JOIN app_user u ON u.id = s.user_id"
            " WHERE s.token_hash = ? AND s.expires_at > ?",
            (digest(value), clock.iso(clock.now())),
        ).fetchone()
    return User.from_row(row) if row else None


def current_user(request: Request) -> User:
    user = optional_user(request)
    if user is None:
        raise ApiError(401)
    return user

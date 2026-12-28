"""Sign-up, sign-in and `me` (R3)."""

from __future__ import annotations

import re
import sqlite3
import unicodedata
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field, StrictBool

from koodu import auth, clock, db
from koodu.auth import User, current_user
from koodu.core import groups
from koodu.errors import ApiError
from koodu.ids import new_id
from koodu.languages import LANGUAGES

router = APIRouter()

# Latin, or one of the scripts people write their names in (Devanagari to Malayalam, and
# Arabic for Urdu). Never both, so that one name cannot be made to look like another.
HANDLE = re.compile(r"[a-z0-9_.]{3,20}|[\u0900-\u0d7f0-9_.]{3,20}|[\u0620-\u06ff0-9_.]{3,20}")
JOINERS = str.maketrans("", "", "\u200c\u200d")  # keyboards differ in these, and nobody sees them
PIN = r"^[0-9]{6}$"


class SignUp(BaseModel):
    handle: str
    pin: str = Field(pattern=PIN)
    lang: str = "en"
    voice_lang: str = "en"
    tz: str = "Asia/Kolkata"
    adult: StrictBool
    invite: str | None = None


class SignIn(BaseModel):
    handle: str
    pin: str = Field(pattern=PIN)


class MePatch(BaseModel):
    name: str | None = Field(None, max_length=40)
    hobby: str | None = Field(None, max_length=100)
    talk_to: str | None = Field(None, max_length=100)
    lang: str | None = None
    voice_lang: str | None = None
    tz: str | None = None
    setup_done: StrictBool | None = None


def _handle(value: str) -> str:
    plain = unicodedata.normalize("NFC", value).translate(JOINERS)
    return plain.strip().lower().removeprefix("@")


def _check(lang: str | None = None, voice_lang: str | None = None, tz: str | None = None):
    for value in (lang, voice_lang):
        if value is not None and value not in LANGUAGES:
            raise ApiError(400)
    if tz is not None:
        try:
            ZoneInfo(tz)
        except (ZoneInfoNotFoundError, ValueError, OSError):
            raise ApiError(400) from None


@router.post("/auth/signup")
def sign_up(body: SignUp, response: Response):
    handle = _handle(body.handle)
    if not HANDLE.fullmatch(handle):
        raise ApiError(400, "errors.handle")
    if not body.adult:
        raise ApiError(400, "errors.adult")
    _check(body.lang, body.voice_lang, body.tz)
    pin_hash = auth.hash_pin(body.pin)
    user_id = new_id()
    try:
        with db.write() as conn:
            conn.execute(
                "INSERT INTO app_user(id, handle, pin_hash, lang, voice_lang, tz, created_at)"
                " VALUES (?, ?, ?, ?, ?, ?, ?)",
                (
                    user_id,
                    handle,
                    pin_hash,
                    body.lang,
                    body.voice_lang,
                    body.tz,
                    clock.iso(clock.now()),
                ),
            )
    except sqlite3.IntegrityError:
        raise ApiError(409, "errors.handle_taken") from None
    auth.start_session(response, user_id)
    with db.read() as conn:
        user = User.from_row(
            conn.execute("SELECT * FROM app_user WHERE id = ?", (user_id,)).fetchone()
        )
    if body.invite:
        try:
            groups.join(body.invite, user)
        except ApiError:
            pass  # the account stands; the join page shows what is wrong with the link
    return user.me()


@router.post("/auth/signin")
def sign_in(body: SignIn, response: Response):
    user = auth.verify(_handle(body.handle), body.pin)
    auth.start_session(response, user.id)
    return user.me()


@router.post("/auth/signout", status_code=204)
def sign_out(request: Request, response: Response):
    auth.end_session(request, response)


@router.get("/me")
def me(user: User = Depends(current_user)):
    return user.me()


@router.patch("/me")
def patch_me(body: MePatch, user: User = Depends(current_user)):
    changes = {k: v for k, v in body.model_dump(exclude_unset=True).items() if v is not None}
    _check(changes.get("lang"), changes.get("voice_lang"), changes.get("tz"))
    for field in ("name", "hobby", "talk_to"):
        if field in changes:
            changes[field] = changes[field].strip()
    if "setup_done" in changes:
        changes["setup_done"] = int(changes["setup_done"])
    with db.write() as conn:
        if changes:
            columns = ", ".join(f"{name} = ?" for name in changes)  # names come from MePatch
            conn.execute(
                f"UPDATE app_user SET {columns} WHERE id = ?", (*changes.values(), user.id)
            )
        row = conn.execute("SELECT * FROM app_user WHERE id = ?", (user.id,)).fetchone()
        if "name" in changes:
            for group_id, members in groups.circle_of(conn, user.id):
                groups.changed(members, group_id)
        if changes.get("setup_done") and not user.setup_done:
            for joined in conn.execute(
                "SELECT m.group_id FROM member m JOIN grp g ON g.id = m.group_id"
                " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
                " AND g.creator_id IS NOT m.user_id",
                (user.id,),
            ).fetchall():
                groups.welcome(conn, user.id, joined["group_id"])
    return User.from_row(row).me()

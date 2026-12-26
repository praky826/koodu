"""HTTP routes (CONTRACTS 2, T9 rows)."""

from __future__ import annotations

import ipaddress
import json
from urllib.parse import urlsplit

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, StrictBool

from koodu import clock, config, db
from koodu.auth import User, current_user
from koodu.errors import ApiError
from koodu.features.notify import prefs as settings_of

router = APIRouter()


class Prefs(BaseModel):
    chai: StrictBool | None = None
    snap: StrictBool | None = None
    call: StrictBool | None = None
    elder: StrictBool | None = None
    wrapped: StrictBool | None = None
    stage: StrictBool | None = None
    question: StrictBool | None = None
    spark: StrictBool | None = None
    muted_groups: list[str] | None = Field(None, max_length=200)


class Keys(BaseModel):
    p256dh: str = Field(min_length=1, max_length=200)
    auth: str = Field(min_length=1, max_length=100)


class Subscription(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1000)
    keys: Keys


class Endpoint(BaseModel):
    endpoint: str = Field(min_length=1, max_length=1000)


class Opened(BaseModel):
    push_id: str = Field(max_length=64)


def _shown(prefs: dict) -> dict:
    return {key: prefs[key] for key in (*settings_of.SWITCHES, "muted_groups")}


@router.get("/push/prefs")
def get_prefs(user: User = Depends(current_user)):
    with db.read() as conn:
        return _shown(settings_of.load(conn, user.id))


@router.put("/push/prefs")
def put_prefs(body: Prefs, user: User = Depends(current_user)):
    changes = body.model_dump(exclude_none=True)
    with db.write() as conn:
        prefs = settings_of.load(conn, user.id)
        if "muted_groups" in changes:
            mine = {
                row["group_id"]
                for row in conn.execute(
                    "SELECT group_id FROM member WHERE user_id = ? AND left_at IS NULL", (user.id,)
                )
            }
            changes["muted_groups"] = sorted(mine & set(changes["muted_groups"]))
        prefs.update(changes)
        settings_of.save(conn, user.id, prefs)
        return _shown(prefs)


@router.get("/push/key")
def key(user: User = Depends(current_user)):
    return {"key": config.vapid_public_key(config.settings().vapid_private_key)}


def _allowed(endpoint: str) -> bool:
    """An https address on the internet: the server will post to it."""
    parts = urlsplit(endpoint)
    host = parts.hostname or ""
    if config.settings().test and parts.scheme == "http" and host == "127.0.0.1":
        return True
    if parts.scheme != "https" or "." not in host or host.endswith((".local", ".internal")):
        return False
    try:
        return ipaddress.ip_address(host).is_global
    except ValueError:  # a name
        return True


@router.post("/push/subscription", status_code=204)
def subscribe(body: Subscription, user: User = Depends(current_user)):
    if not _allowed(body.endpoint):
        raise ApiError(400)
    with db.write() as conn:
        # One browser belongs to whoever is signed in on it now.
        conn.execute(
            "INSERT INTO push_sub(endpoint, user_id, keys_json) VALUES (?, ?, ?)"
            " ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id,"
            " keys_json = excluded.keys_json, dead_at = NULL",
            (body.endpoint, user.id, json.dumps(body.keys.model_dump())),
        )
        settings_of.start_queues(conn, user.id)


@router.delete("/push/subscription", status_code=204)
def unsubscribe(body: Endpoint, user: User = Depends(current_user)):
    with db.write() as conn:
        conn.execute(
            "DELETE FROM push_sub WHERE endpoint = ? AND user_id = ?", (body.endpoint, user.id)
        )


@router.post("/push/opened", status_code=204)
def opened(body: Opened, user: User = Depends(current_user)):
    with db.write() as conn:
        conn.execute(
            "UPDATE push_item SET opened_at = ? WHERE id = ? AND user_id = ? AND state = 'sent'",
            (clock.iso(clock.now(user.world_id)), body.push_id, user.id),
        )

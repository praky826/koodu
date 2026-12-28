"""The sample people act on their own (R30).

They use the HTTP API inside this process, each with their own session, as anyone's
browser would. What is due is read from the tables, so a restart or a second look does
nothing twice, and nothing extra is written down about who was on a call.
"""

from __future__ import annotations

import logging
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

import httpx

from koodu import auth, clock, config, db, policy
from koodu.db import Conn
from koodu.features.demo import sample
from koodu.features.demo.seed import LASTS
from koodu.ids import digest, token

log = logging.getLogger("koodu.demo")

JOIN_AFTER = (timedelta(seconds=3), timedelta(seconds=9))  # two of them pick up
BEAT_EVERY = timedelta(seconds=8)
GONE_AFTER = timedelta(seconds=25)
REPLY_AFTER = (timedelta(seconds=6), timedelta(seconds=15))
STORY_AFTER = timedelta(seconds=8)
ANSWER_WITHIN = timedelta(minutes=10)

_app = None
_tokens: dict[str, str] = {}
_busy: set[str] = set()

# One request of one sample person: (user id, method, path, httpx arguments).
Step = tuple[str, str, str, dict]


def use(app) -> None:
    global _app
    _app = app


def _sign_in(user_id: str) -> str:
    value = token()
    with db.write() as conn:
        conn.execute(
            "INSERT INTO session(token_hash, user_id, expires_at) VALUES (?, ?, ?)",
            (digest(value), user_id, clock.iso(clock.now() + LASTS)),
        )
    _tokens[user_id] = value
    return value


async def do(step: Step) -> httpx.Response:
    user_id, method, path, arguments = step
    origin = config.settings().origin
    transport = httpx.ASGITransport(app=_app, raise_app_exceptions=False)
    value = _tokens.get(user_id) or _sign_in(user_id)
    async with httpx.AsyncClient(transport=transport, base_url=origin) as client:
        for again in (False, True):
            if again:
                value = _sign_in(user_id)
            headers = {"Origin": origin, "Cookie": f"{auth.COOKIE}={value}"}
            response = await client.request(method, f"/api{path}", headers=headers, **arguments)
            if response.status_code != 401:
                break
    if response.status_code >= 400:
        log.info("sample person refused status=%s", response.status_code)
    return response


def photo_step(user_id: str, client_id: str, spec: dict, **form) -> Step:
    return (
        user_id,
        "POST",
        "/photos",
        {
            "data": {"client_id": client_id, "caption": spec["caption"], **form},
            "files": {"file": ("sample.webp", sample.picture(spec["picture"]), "image/webp")},
        },
    )


def _cast(conn: Conn, world_id: str):
    """(the guest's row, {key: user id}) or (None, {}) once the sandbox is gone."""
    guest, people = None, {}
    for row in conn.execute("SELECT id, handle, tz FROM app_user WHERE world_id = ?", (world_id,)):
        key = sample.key_of(row["handle"])
        if key:
            people[key] = row["id"]
        elif row["handle"].startswith("guest."):
            guest = row
    return guest, people


def _stories(conn: Conn, people: dict, now: datetime) -> list[Step]:
    """Each of them answers the week's question, so there is always something to unlock."""
    week = sample.week_of(now)
    told = {
        row["author_id"]
        for row in conn.execute("SELECT author_id FROM story WHERE week = ?", (week,))
    }
    return [
        (people[key], "POST", "/stories", {"json": {"text": who["story"]}})
        for key, who in sample.data()["people"].items()
        if key in people and people[key] not in told
    ]


def _calls(conn: Conn, world_id: str, guest_id: str, people: dict, now: datetime) -> list[Step]:
    """They pick up when the guest calls, stay while the guest stays, then hang up."""
    ours = set(people.values())
    steps: list[Step] = []
    live = conn.execute(
        "SELECT c.group_id, c.opened_at FROM live_call c JOIN grp g ON g.id = c.group_id"
        " WHERE g.world_id = ?",
        (world_id,),
    ).fetchall()
    for call in live:
        group_id = call["group_id"]
        beats = {
            row["user_id"]: clock.parse(row["beat_at"])
            for row in conn.execute(
                "SELECT user_id, beat_at FROM live_presence WHERE group_id = ?", (group_id,)
            )
        }
        here = guest_id in beats and now - beats[guest_id] < GONE_AFTER
        path = f"/groups/{group_id}/call"
        if not here:
            steps += [(id, "POST", f"{path}/leave", {}) for id in beats if id in ours]
            continue
        members = [
            row["user_id"]
            for row in conn.execute(
                "SELECT user_id FROM member WHERE group_id = ? AND left_at IS NULL"
                " AND removed = 0 ORDER BY rowid",
                (group_id,),
            )
            if row["user_id"] in ours
        ]
        opened = clock.parse(call["opened_at"])
        for id, after in zip(members, JOIN_AFTER, strict=False):
            # A beat joins an open call and never opens a new one, so nobody is rung.
            if (id not in beats and now >= opened + after) or (
                id in beats and now - beats[id] >= BEAT_EVERY
            ):
                steps.append((id, "POST", f"{path}/beat", {}))
    return steps


def _pair_calls(conn: Conn, guest_id: str, people: dict, now: datetime) -> list[Step]:
    """Whoever the guest rings picks up, and stays as long as the guest does."""
    ours = set(people.values())
    steps: list[Step] = []
    for call in conn.execute(
        "SELECT a_id, b_id, opened_at FROM pair_call WHERE a_id = ? OR b_id = ?",
        (guest_id, guest_id),
    ).fetchall():
        id = call["b_id"] if call["a_id"] == guest_id else call["a_id"]
        if id not in ours:
            continue
        beats = {
            row["user_id"]: clock.parse(row["beat_at"])
            for row in conn.execute(
                "SELECT user_id, beat_at FROM pair_presence WHERE a_id = ? AND b_id = ?",
                (call["a_id"], call["b_id"]),
            )
        }
        if guest_id not in beats or now - beats[guest_id] >= GONE_AFTER:
            continue  # the call ends by itself
        late = id not in beats and now >= clock.parse(call["opened_at"]) + JOIN_AFTER[0]
        if late or (id in beats and now - beats[id] >= BEAT_EVERY):
            steps.append((id, "POST", f"/people/{guest_id}/beat", {}))
    return steps


def _four_pm(conn: Conn, guest, people: dict, now: datetime) -> list[Step]:
    """In the 4 pm half hour their instants arrive one after another."""
    local = now.astimezone(ZoneInfo(guest["tz"]))
    four = datetime.combine(local.date(), time(16), local.tzinfo)
    if not four <= local <= four + timedelta(minutes=30):
        return []
    steps = []
    for spec in sample.data()["four_pm"]:
        id = people.get(spec["by"])
        if id is None or local < four + timedelta(seconds=spec["after"]):
            continue
        sent = conn.execute(
            "SELECT 1 FROM photo WHERE owner_id = ? AND kind = 'instant' AND created_at >= ?",
            (id, clock.iso(four)),
        ).fetchone()
        if not sent:
            steps.append(photo_step(id, f"4pm-{local.date()}", spec, kind="instant"))
    return steps


def _answers(conn: Conn, guest_id: str, people: dict, now: datetime) -> list[Step]:
    """Two of them open each photo the guest sends, react and reply."""
    keys = {id: key for key, id in people.items()}
    replies = sample.data()["replies"]
    photos = conn.execute(
        "SELECT id, release_at FROM photo WHERE owner_id = ? AND release_at <= ?"
        " AND created_at >= ?",
        (guest_id, clock.iso(now), clock.iso(now - ANSWER_WITHIN)),
    ).fetchall()
    steps: list[Step] = []
    for photo in photos:
        views = conn.execute(
            "SELECT viewer_id, opened_at FROM photo_view WHERE photo_id = ?", (photo["id"],)
        ).fetchall()
        opened = {v["viewer_id"]: v["opened_at"] for v in views if v["viewer_id"] in keys}
        # The two with their own words first, then whoever comes first in the sample.
        order = [people[key] for key in (*replies, *sample.data()["people"]) if key in people]
        chosen = [id for id in dict.fromkeys(order) if id in opened][: len(REPLY_AFTER)]
        released = clock.parse(photo["release_at"])
        for id, after in zip(chosen, REPLY_AFTER, strict=False):
            if opened[id] or now < released + after:
                continue
            path = f"/photos/{photo['id']}"
            words = replies.get(keys[id], replies["other"])
            steps += [
                (id, "POST", f"{path}/open", {}),
                (id, "PUT", f"{path}/reactions", {"json": {"laugh": True, "heart": True}}),
                (id, "POST", f"{path}/reply", {"json": {"text": words}}),
                (id, "POST", f"{path}/close", {}),
            ]
    return steps


def _story_answers(conn: Conn, guest_id: str, people: dict, now: datetime) -> list[Step]:
    """Someone loves the guest's story and writes back."""
    steps: list[Step] = []
    for key in ("rohit", "amma"):
        id = people.get(key)
        if id is None:
            continue
        row = conn.execute(
            "SELECT s.id, s.created_at FROM story_delivery d JOIN story s ON s.id = d.story_id"
            " WHERE d.author_id = ? AND d.viewer_id = ? AND d.week = ?",
            (guest_id, id, sample.week_of(now)),
        ).fetchone()
        if row is None or now < clock.parse(row["created_at"]) + STORY_AFTER:
            continue
        done = conn.execute(
            "SELECT 1 FROM reply WHERE on_id = ? AND sender_id = ?", (row["id"], id)
        ).fetchone()
        if not done:
            words = sample.data()["story_reply"]
            steps += [
                (id, "PUT", f"/stories/{row['id']}/love", {"json": {"on": True}}),
                (id, "POST", f"/stories/{row['id']}/reply", {"json": {"text": words}}),
            ]
    return steps


def due(world_id: str) -> list[Step]:
    """What the sample people of this sandbox should do now. Reads only."""
    now = clock.now(world_id)
    with db.read() as conn:
        guest, people = _cast(conn, world_id)
        if guest is None:
            return []
        # Someone the guest has blocked can't answer them, and would be asked for ever.
        blocked = policy.hidden(conn, guest["id"])
        friends = {key: id for key, id in people.items() if id not in blocked}
        return [
            *_stories(conn, people, now),
            *_calls(conn, world_id, guest["id"], people, now),
            *_pair_calls(conn, guest["id"], friends, now),
            *_four_pm(conn, guest, people, now),
            *_answers(conn, guest["id"], friends, now),
            *_story_answers(conn, guest["id"], friends, now),
        ]


async def act(world_id: str) -> None:
    """Never call this inside a transaction: every step is a request of its own."""
    if _app is None or world_id in _busy:
        return
    _busy.add(world_id)
    try:
        for step in due(world_id):
            await do(step)
    finally:
        _busy.discard(world_id)

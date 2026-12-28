"""Which queued pushes go out, and in what words (SPEC Notification rules).

`claim` decides and marks the rows in one transaction, so a tick and `on_push` can
never both take the same one. The network comes afterwards.
"""

from __future__ import annotations

import json
import threading
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from koodu import clock, db, i18n, languages, scheduler
from koodu.db import Conn
from koodu.features.notify import prefs as settings_of
from koodu.features.notify.send import Outgoing, send_all

# Best first (rule 5).
ORDER = (
    "call",
    "elder_call_me",
    "elder_message",
    "joined",
    "wrapped",
    "snap",
    "chai",
    "stage",
    "plant",
    "question",
    "spark",
)
SWITCH = {kind: kind for kind in ORDER} | {"elder_call_me": "elder", "elder_message": "elder"}
SWITCH["plant"] = "stage"
SWITCH["joined"] = "call"  # it is there so that somebody rings them
MORNING_KINDS = {"wrapped", "elder_message", "elder_call_me", "joined"}  # wait out the night
PATHS = {
    "chai": "/moments/new",
    "snap": "/g/{g}",
    "elder_message": "/g/{g}/ajji",
    "elder_call_me": "/g/{g}/ajji",
    "joined": "/g/{g}/people",
    "wrapped": "/g/{g}/wrapped",
    "question": "/",
}
TTL = {"call": 45, "chai": 3600}  # seconds; others 6 hours
TTL_OTHER = 6 * 3600
QUIET_FROM, QUIET_TO, MORNING = time(21, 30), time(8), time(9)
A_DAY = 3
APART = timedelta(minutes=90)
BUNDLE = timedelta(minutes=60)
CALL_LIFE = timedelta(seconds=TTL["call"])


def ttl(kind: str) -> int:
    return TTL.get(kind, TTL_OTHER)


def local_date(stamp: str, zone: ZoneInfo):
    return clock.parse(stamp).astimezone(zone).date()


def next_morning(now: datetime, zone: ZoneInfo) -> datetime:
    local = now.astimezone(zone)
    day = local.date() if local.time() < MORNING else local.date() + timedelta(days=1)
    return datetime.combine(day, MORNING, zone)


def _close(conn: Conn, item, state: str = "dropped") -> None:
    conn.execute("UPDATE push_item SET state = ? WHERE id = ?", (state, item["id"]))


def _muted(prefs: dict, item) -> bool:
    return item["kind"] == "call" and item["group_id"] in prefs["muted_groups"]


def _instant_growth(conn: Conn, group_id: str) -> bool:
    """Whether an instant is what last grew the tulsi: then nothing may be sent."""
    row = conn.execute(
        "SELECT p.kind AS photo FROM event e LEFT JOIN photo p ON p.id = e.ref_id"
        " AND e.kind = 'photo' WHERE e.group_id = ? AND e.id <"
        " (SELECT max(id) FROM event WHERE group_id = ? AND kind = 'stage')"
        " ORDER BY e.id DESC LIMIT 1",
        (group_id, group_id),
    ).fetchone()
    return bool(row) and row["photo"] == "instant"


def _values(conn: Conn, item, n: int) -> dict:
    """Only what a lock screen may show: names and a number, never words someone wrote."""
    given = json.loads(item["vars_json"])
    values = {k: given[k] for k in ("name", "group", "elder", "plant", "n") if given.get(k)}
    if "group" not in values and item["group_id"]:
        row = conn.execute("SELECT name FROM grp WHERE id = ?", (item["group_id"],)).fetchone()
        if row:
            values["group"] = row["name"]
    if n > 1:
        values["n"] = n
    return values


def _render(conn: Conn, user, prefs: dict, item, n: int) -> tuple[str, str] | None:
    """(variant id, payload), or None when there are no words for it."""
    kind = "snap_many" if n > 1 else item["kind"]
    if kind not in settings_of.bank():
        return None
    values = _values(conn, item, n)
    language = languages.LANGUAGES.get(user["lang"])
    plain_only = language is not None and language.set == "B"
    by_id = {v["id"]: v for v in settings_of.bank()[kind]}
    order = settings_of.queue(prefs, kind)
    for variant_id in order:
        variant = by_id[variant_id]
        if plain_only and not variant.get("plain"):
            continue
        needs = i18n.PLACEHOLDER.findall(variant["title"] + variant["body"])
        if not set(needs) <= set(values):
            continue
        order.remove(variant_id)
        order.append(variant_id)
        path = PATHS.get(item["kind"], "/g/{g}")
        if "{g}" in path:
            path = path.format(g=item["group_id"]) if item["group_id"] else "/"
        payload = {
            "title": i18n.text(user["lang"], f"notif.{variant_id}.title", values),
            "body": i18n.text(user["lang"], f"notif.{variant_id}.body", values),
            "url": path,
            "push_id": item["id"],
        }
        return variant_id, json.dumps(payload, ensure_ascii=False)
    return None


def _send_item(conn: Conn, user, prefs: dict, subs, item, now: datetime, n: int = 1):
    rendered = _render(conn, user, prefs, item, n)
    if rendered is None:
        _close(conn, item)
        return []
    variant, payload = rendered
    conn.execute(
        "UPDATE push_item SET state = 'sent', variant = ?, sent_at = ? WHERE id = ?",
        (variant, clock.iso(now), item["id"]),
    )
    settings_of.save(conn, user["id"], prefs)
    return [Outgoing(s["endpoint"], s["keys_json"], payload, ttl(item["kind"])) for s in subs]


def _for_user(conn: Conn, user, items: list, now: datetime) -> list[Outgoing]:
    prefs = settings_of.load(conn, user["id"])
    subs = conn.execute(
        "SELECT endpoint, keys_json FROM push_sub WHERE user_id = ? AND dead_at IS NULL",
        (user["id"],),
    ).fetchall()
    zone = ZoneInfo(user["tz"])
    at = now.astimezone(zone).time()
    quiet = at >= QUIET_FROM or at < QUIET_TO
    out: list[Outgoing] = []
    waiting = []
    for item in items:
        kind = item["kind"]
        age = now - clock.parse(item["send_after"])
        if (
            kind not in ORDER
            or not subs
            or not prefs[SWITCH[kind]]
            or _muted(prefs, item)
            or age > timedelta(seconds=ttl(kind))
            or (kind == "stage" and _instant_growth(conn, item["group_id"]))
        ):
            _close(conn, item)
        elif kind == "call":
            out += _send_item(conn, user, prefs, subs, item, now)
        elif quiet and kind in MORNING_KINDS:
            conn.execute(
                "UPDATE push_item SET send_after = ? WHERE id = ?",
                (clock.iso(next_morning(now, zone)), item["id"]),
            )
        elif quiet:
            _close(conn, item)
        else:
            waiting.append(item)
    if not waiting:
        return out

    sent = conn.execute(
        "SELECT kind, group_id, sent_at FROM push_item"
        " WHERE user_id = ? AND state = 'sent' AND kind != 'call' AND sent_at >= ?",
        (user["id"], clock.iso(now - timedelta(days=2))),
    ).fetchall()
    today = now.astimezone(zone).date()
    capped = sum(1 for s in sent if local_date(s["sent_at"], zone) == today) >= A_DAY or any(
        now - clock.parse(s["sent_at"]) < APART for s in sent
    )

    # One entry a push: snaps of a group are bundled (rule 6).
    bundles: dict[tuple, list] = {}
    for item in waiting:
        key = ("snap", item["group_id"]) if item["kind"] == "snap" else (item["id"],)
        bundles.setdefault(key, []).append(item)
    lately = {
        s["group_id"]
        for s in sent
        if s["kind"] == "snap" and now - clock.parse(s["sent_at"]) < BUNDLE
    }
    for bundle in sorted(bundles.values(), key=lambda b: ORDER.index(b[0]["kind"])):
        first = bundle[-1]
        rest = bundle[:-1]
        if capped or (first["kind"] == "snap" and first["group_id"] in lately):
            rest = bundle
        else:
            out += _send_item(conn, user, prefs, subs, first, now, len(bundle))
            capped = True  # the next would be less than 90 minutes later
        for item in rest:
            _close(conn, item)
    return out


def claim(conn: Conn, world_id: str | None, ids: list[str] | None = None) -> list[Outgoing]:
    """Deal with the queued items of one world. With `ids`, only calls among those."""
    now = clock.now(world_id)
    sql = (
        "SELECT i.* FROM push_item i JOIN app_user u ON u.id = i.user_id"
        " WHERE i.state = 'queued' AND u.world_id IS ? AND i.send_after <= ?"
    )
    args: list = [world_id, clock.iso(now)]
    if ids is not None:
        sql += f" AND i.kind = 'call' AND i.id IN ({','.join('?' * len(ids))})"
        args += ids
    out: list[Outgoing] = []
    with conn.tx():
        by_user: dict[str, list] = {}
        for item in conn.execute(sql + " ORDER BY i.created_at, i.rowid", args).fetchall():
            by_user.setdefault(item["user_id"], []).append(item)
        for user_id, items in by_user.items():
            if world_id is not None:  # a sandbox sends nothing
                for item in items:
                    _close(conn, item)
                continue
            user = conn.execute(
                "SELECT id, lang, tz FROM app_user WHERE id = ?", (user_id,)
            ).fetchone()
            out += _for_user(conn, user, items, now)
    return out


def on_push(item_ids: list[str]) -> None:
    """Called when a push has been stored. A call rings now, without holding up the
    request that started it; anything else goes at a tick a moment from now."""
    with db.read() as conn:
        marks = ",".join("?" * len(item_ids))
        found = conn.execute(
            "SELECT i.kind, u.world_id FROM push_item i JOIN app_user u ON u.id = i.user_id"
            f" WHERE i.id IN ({marks}) LIMIT 1",
            item_ids,
        ).fetchone()
    if found is None:
        return
    if found["kind"] != "call":
        scheduler.wake(clock.now() + timedelta(seconds=1))
        return
    with db.write() as conn:
        messages = claim(conn, found["world_id"], item_ids)
    # Once it has run out, a tick removes the rows (see jobs.forget_calls).
    scheduler.wake(clock.now() + CALL_LIFE + timedelta(seconds=1))
    if messages:
        threading.Thread(target=send_all, args=(messages,), daemon=True).start()

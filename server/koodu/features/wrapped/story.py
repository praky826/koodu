"""The week as a story: a title and a sentence for each thing the group could already see.

It is made from moments, memories told to the whole group, finished quests, revealed games
and the plant. Never from private or chosen-people memories, never from snaps, and it says
neither who reacted nor who did a quest. What is stored is ids, counts and sentences; every
item is looked up again each time it is shown, and one that is gone throws the story away.
"""

from __future__ import annotations

import json
from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from koodu import clock, i18n, policy, tulsi
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.wrapped import closest
from koodu.features.wrapped.jobs import EIGHT_PM, KEPT, WEEK, _last_saturday

LINE_MAX = 160
PICTURED = ("laughs", "loved", "missed", "game", "photo")


@dataclass
class Week:
    group: object  # the grp row
    week_start: str
    start: datetime
    end: datetime
    so_far: bool  # still going on, so nothing about it is stored

    @property
    def span(self) -> tuple[str, str]:
        return clock.iso(self.start), clock.iso(self.end)


def _say(key: str, **values) -> str:
    return i18n.text("en", f"wrapped.{key}", {k: str(v) for k, v in values.items()})


def _short(text: str) -> str:
    text = " ".join((text or "").split())
    return text if len(text) <= LINE_MAX else text[:LINE_MAX].rsplit(" ", 1)[0] + "…"


def find_week(conn: Conn, user, group_id: str, week_start: str | None) -> Week:
    """The week asked for (or the latest finished one), or 404."""
    group = policy.require_group(conn, user.id, group_id)
    now = clock.now(group["world_id"])
    current = _last_saturday(now, group["tz"])
    if week_start == current.date().isoformat():
        return Week(group, week_start, current, now, True)
    if not policy.can_see(conn, user.id, "wrapped", group_id):
        raise ApiError(404)
    row = conn.execute(
        "SELECT week_start, built_at FROM wrapped WHERE group_id = ?"
        " ORDER BY week_start DESC LIMIT 1",
        (group_id,),
    ).fetchone()
    if row["built_at"] <= clock.iso(now - KEPT) or week_start not in (None, row["week_start"]):
        raise ApiError(404)
    closes = datetime.combine(
        date.fromisoformat(row["week_start"]) + WEEK, EIGHT_PM, ZoneInfo(group["tz"])
    )
    return Week(group, row["week_start"], closes - WEEK, closes, False)


def this_week(group) -> str:
    return _last_saturday(clock.now(group["world_id"]), group["tz"]).date().isoformat()


# --- what goes in ----------------------------------------------------------------------


def _moments(conn: Conn, week: Week, members: set[str]) -> list[dict]:
    rows = conn.execute(
        "SELECT m.* FROM moment m JOIN moment_group mg ON mg.moment_id = m.id"
        " WHERE mg.group_id = ? AND m.created_at > ? AND m.created_at <= ?"
        " ORDER BY m.created_at, m.rowid",
        (week.group["id"], *week.span),
    ).fetchall()
    out = []
    for row in rows:
        if row["owner_id"] not in members:
            continue
        kinds = [
            r["kind"]
            for r in conn.execute(
                "SELECT kind, user_id FROM moment_react WHERE moment_id = ?", (row["id"],)
            )
            if r["user_id"] in members and r["user_id"] != row["owner_id"]
        ]
        laughs = kinds.count("laugh")
        out.append(dict(row) | {"laughs": laughs, "loved": len(kinds) - laughs})
    return out


def _photos(conn: Conn, week: Week, members: set[str]) -> list[dict]:
    """Photos whose senders let them come back. Snaps never do here."""
    if week.so_far:
        return []
    row = conn.execute(
        "SELECT slides_json FROM wrapped WHERE group_id = ? AND week_start = ?",
        (week.group["id"], week.week_start),
    ).fetchone()
    ids = [s["photo_id"] for s in json.loads(row["slides_json"]) if "photo_id" in s] if row else []
    return [
        {"id": f"photo{n}", "type": "photo", "ref": ref}
        for n, ref in enumerate(dict.fromkeys(ids))
        if (found := _photo(conn, ref)) and found["owner_id"] in members
    ][:3]


def _photo(conn: Conn, ref: str):
    return conn.execute(
        "SELECT id, owner_id, caption, file FROM photo"
        " WHERE id = ? AND kind = 'instant' AND no_reuse = 0 AND file IS NOT NULL",
        (ref,),
    ).fetchone()


def collect(conn: Conn, week: Week) -> list[dict]:
    """The items every member of the group could see, in the order they are shown."""
    gid = week.group["id"]
    members = policy.active_members(conn, gid)
    moments = _moments(conn, week, members)
    items: list[dict] = []
    used = set()
    for type in ("laughs", "loved"):
        left = [m for m in moments if m["id"] not in used]
        best = max(left, key=lambda m: m[type], default=None)
        if best and best[type]:
            used.add(best["id"])
            items.append({"id": type, "type": type, "ref": best["id"], "n": best[type]})
    items += _photos(conn, week, members)
    memory = conn.execute(
        "SELECT id, author_id FROM memory WHERE group_id = ? AND visibility = 'group'"
        " AND state = 'ready' AND reply_to IS NULL AND created_at > ? AND created_at <= ?"
        " ORDER BY (SELECT COUNT(*) FROM memory r WHERE r.reply_to = memory.id) DESC,"
        " LENGTH(text) DESC, created_at LIMIT 20",
        (gid, *week.span),
    ).fetchall()
    memory = [m for m in memory if m["author_id"] in members]
    if memory:
        items.append({"id": "story", "type": "story", "ref": memory[0]["id"]})
    days = [
        r["local_date"]
        for r in conn.execute(
            "SELECT DISTINCT local_date FROM event WHERE group_id = ? AND kind = 'quest'"
            " AND created_at > ? AND created_at <= ? ORDER BY local_date",
            (gid, *week.span),
        )
    ]
    if days:
        last = conn.execute(
            "SELECT title FROM quest WHERE group_id = ? AND local_date = ?", (gid, days[-1])
        ).fetchone()
        title = last["title"] if last else ""
        items.append({"id": "quest", "type": "quest", "n": len(days), "title": title})
    game = conn.execute(
        "SELECT id, owner_id FROM game WHERE group_id = ? AND state = 'done'"
        " AND created_at > ? AND created_at <= ? ORDER BY created_at DESC",
        (gid, *week.span),
    ).fetchall()
    game = [g for g in game if g["owner_id"] in members]
    if game:
        items.append({"id": "game", "type": "game", "ref": game[0]["id"]})
    grown = _plant(conn, week)
    if grown["parts"] or grown["bloomed"] or not week.so_far:
        items.append(grown)
    return items


PART = {
    "talk": "branch",
    "game": "branch",
    "photo": "leaf",
    "quest": "stem",
    "memory": "trunk",
    "elder": "trunk",
}


def _plant(conn: Conn, week: Week) -> dict:
    zone = ZoneInfo(week.group["tz"])
    first = week.start.astimezone(zone).date().isoformat()
    last = week.end.astimezone(zone).date().isoformat()
    kinds = {
        kind
        for row in conn.execute(
            "SELECT kinds_json FROM growth_day WHERE group_id = ? AND local_date > ?"
            " AND local_date <= ?",
            (week.group["id"], first, last),
        )
        for kind in json.loads(row["kinds_json"])
    }
    bloomed = conn.execute(
        "SELECT 1 FROM growth_bloom WHERE group_id = ? AND created_at > ? AND created_at <= ?",
        (week.group["id"], *week.span),
    ).fetchone()
    return {
        "id": "grew",
        "type": "grew",
        "stage": tulsi.state(conn, week.group["id"])["stage"],
        "bloomed": bloomed is not None,
        "parts": [p for p in ("branch", "leaf", "stem", "trunk") if p in {PART[k] for k in kinds}],
        "kinds": sorted(kinds),
    }


# --- words -----------------------------------------------------------------------------


def _source(conn: Conn, group_id: str, item: dict) -> dict | None:
    """What an item points at, read fresh; None once it is gone or no longer the group's."""
    type, ref = item["type"], item.get("ref")
    if type in ("laughs", "loved", "missed"):
        row = conn.execute(
            "SELECT m.id, m.owner_id, m.caption AS text, m.file FROM moment m"
            " JOIN moment_group mg ON mg.moment_id = m.id WHERE m.id = ? AND mg.group_id = ?",
            (ref, group_id),
        ).fetchone()
    elif type == "photo":
        row = _photo(conn, ref)
        row = row and dict(row) | {"text": row["caption"]}
    elif type == "story":
        row = conn.execute(
            "SELECT id, author_id AS owner_id, title, summary, text, NULL AS file FROM memory"
            " WHERE id = ? AND group_id = ? AND visibility = 'group' AND state = 'ready'",
            (ref, group_id),
        ).fetchone()
        row = row and dict(row) | {"text": _short(row["summary"] or row["text"])}
    elif type == "game":
        row = conn.execute(
            "SELECT id, owner_id, answer AS text, file FROM game"
            " WHERE id = ? AND group_id = ? AND state = 'done'",
            (ref, group_id),
        ).fetchone()
    else:
        return {"owner_id": None}
    return dict(row) if row else None


def _plain(item: dict, source: dict) -> str:
    type = item["type"]
    if type in ("laughs", "loved"):
        return _say(f"line.{type}_one" if item["n"] == 1 else f"line.{type}", n=item["n"])
    if type == "story":
        return source["text"] or _say("line.story")
    if type == "quest":
        if not item["title"]:
            return _say("line.quest_plain")
        if item["n"] == 1:
            return _say("line.quest_one", title=item["title"])
        return _say("line.quest", n=item["n"], title=item["title"])
    if type == "game":
        return _say("line.game", answer=source["text"])
    if type == "grew":
        return _say("line.bloomed" if item["bloomed"] else f"line.stage_{item['stage']}")
    return _say(f"line.{type}")


def _fact(item: dict, source: dict) -> str | None:
    """What the writer is told. No names, so it cannot say who."""
    told = f'"{source.get("title", "")}". {source.get("text")}'
    said = f' It is captioned "{source["text"]}".' if source.get("text") else ""
    return {
        "laughs": f"This moment got the most laughs of the week.{said}",
        "loved": f"This moment was the most loved of the week.{said}",
        "photo": f"A photo from the week.{said}",
        "story": f"A memory was told to everyone: {told}",
        "quest": _plain(item, source) if item["type"] == "quest" else "",
        "game": f'An old photo was guessed in a game. It showed: "{source.get("text")}".',
    }.get(item["type"])


def plain_title(week: Week) -> str:
    return _say("title.so_far" if week.so_far else "title.week")


def spare(conn: Conn, week: Week, items: list[dict]) -> tuple[list[dict], dict]:
    """(facts for the writer, the plain words used without one)."""
    facts, lines = [], {}
    for item in items:
        source = _source(conn, week.group["id"], item)
        if source is None:
            continue
        lines[item["id"]] = _plain(item, source)
        if fact := _fact(item, source):
            facts.append({"id": item["id"], "fact": fact})
    return facts, {"title": plain_title(week), "lines": lines}


# --- kept ------------------------------------------------------------------------------


def stored(conn: Conn, week: Week) -> dict | None:
    """{"items", "title", "lines", "source"}, or None when it must be made (again)."""
    if week.so_far:
        return None
    row = conn.execute(
        "SELECT story_json, source FROM wrap_story WHERE group_id = ? AND week_start = ?",
        (week.group["id"], week.week_start),
    ).fetchone()
    if row is None:
        return None
    found = json.loads(row["story_json"]) | {"source": row["source"]}
    return found if _whole(conn, week.group["id"], found["items"]) else None


def _whole(conn: Conn, group_id: str, items: list[dict]) -> bool:
    members = policy.active_members(conn, group_id)
    for item in items:
        source = _source(conn, group_id, item)
        if source is None or (source["owner_id"] and source["owner_id"] not in members):
            return False
    return True


def keep(conn: Conn, week: Week, items: list[dict], made: dict, source: str) -> None:
    if not _whole(conn, week.group["id"], items):
        return
    conn.execute(
        "INSERT OR REPLACE INTO wrap_story(group_id, week_start, story_json, source, created_at)"
        " VALUES (?, ?, ?, ?, ?)",
        (
            week.group["id"],
            week.week_start,
            json.dumps({"items": items, **made}, ensure_ascii=False),
            source,
            clock.iso(clock.now(week.group["world_id"])),
        ),
    )


def tidy(conn: Conn) -> None:
    """Nightly: stories whose week is over or that quote something since taken back."""
    conn.execute(
        "DELETE FROM wrap_story WHERE NOT EXISTS (SELECT 1 FROM wrapped w"
        " WHERE w.group_id = wrap_story.group_id AND w.week_start = wrap_story.week_start)"
    )
    for row in conn.execute("SELECT group_id, week_start, story_json FROM wrap_story").fetchall():
        if not _whole(conn, row["group_id"], json.loads(row["story_json"])["items"]):
            conn.execute(
                "DELETE FROM wrap_story WHERE group_id = ? AND week_start = ?",
                (row["group_id"], row["week_start"]),
            )


# --- shown -----------------------------------------------------------------------------


def _missed(conn: Conn, user, week: Week, items: list[dict], shown: set[str]) -> dict | None:
    """The viewer's own: a moment they have not opened. Never stored, never told."""
    used = {item.get("ref") for item in items}
    row = conn.execute(
        "SELECT m.id, m.owner_id FROM moment m JOIN moment_group mg ON mg.moment_id = m.id"
        " WHERE mg.group_id = ? AND m.created_at > ? AND m.created_at <= ? AND m.owner_id != ?"
        " AND NOT EXISTS (SELECT 1 FROM moment_seen s WHERE s.moment_id = m.id AND s.user_id = ?)"
        " ORDER BY m.created_at DESC",
        (week.group["id"], *week.span, user.id, user.id),
    ).fetchall()
    for one in row:
        if one["owner_id"] in shown and one["id"] not in used:
            return {"id": "missed", "type": "missed", "ref": one["id"]}
    return None


def _closest(conn: Conn, user, week: Week) -> dict | None:
    """The viewer's own page: who the echoes bring them together with. Never stored or told."""
    found = closest.find(conn, user.id, week.group["id"], clock.iso(week.end))
    if found is None:
        return None
    echo = found["echo"]
    name = found["person"]["name"]
    return {
        "id": "closest",
        "type": "closest",
        "line": _say("line.closest", name=name, n=found["n"]),
        "name": name,
        "person_id": found["person"]["id"],
        "n": found["n"],
        "also": found["also"],
        "memory_id": echo["id"],
        "by": echo["by"],
        "quote": _short(echo["quote"]),
        "lang": echo["lang"],
    }


def show(conn: Conn, user, week: Week, own: bool = True) -> dict:
    """The week as this person may see it now. `own`: with the page on who they are closest
    with, which is not about the week and so is no part of its card."""
    gid = week.group["id"]
    shown = policy.active_members(conn, gid) - policy.hidden(conn, user.id)
    kept = stored(conn, week)
    items = kept["items"] if kept else collect(conn, week)
    _, plain = spare(conn, week, items)
    lines = plain["lines"] | (kept["lines"] if kept else {})
    everything = True
    slides = []
    missed = _missed(conn, user, week, items, shown)
    if missed:
        at = next((n for n, i in enumerate(items) if i["type"] == "grew"), len(items))
        items = [*items[:at], missed, *items[at:]]
    for item in items:
        source = _source(conn, gid, item)
        if source is None or (source["owner_id"] and source["owner_id"] not in shown):
            everything = False
            continue
        out = {"id": item["id"], "type": item["type"]}
        out["line"] = lines.get(item["id"]) or _plain(item, source)
        if source["owner_id"]:
            who = conn.execute(
                "SELECT name, handle FROM app_user WHERE id = ?", (source["owner_id"],)
            ).fetchone()
            out["name"] = who["name"] or who["handle"]
        if item["type"] in PICTURED:
            out["image"] = f"/api/groups/{gid}/wrap-story/{week.week_start}/image/{item['id']}"
            if source.get("text"):
                out["caption"] = source["text"]
        if item["type"] == "story":
            out |= {"memory_id": item["ref"], "title": source["title"]}
        for key in ("n", "title", "stage", "bloomed", "parts", "kinds"):
            if key in item:
                out[key] = item[key]
        slides.append(out)
    if own and slides and (found := _closest(conn, user, week)):
        at = next((n for n, s in enumerate(slides) if s["type"] == "grew"), len(slides))
        slides.insert(at, found)
    title = plain["title"]
    # A title written from something this person may not see is not shown to them.
    if kept and everything:
        title = kept["title"]
    return {
        "group_id": gid,
        "name": week.group["name"],
        "week_start": week.week_start,
        "from": clock.iso(week.start),
        "to": clock.iso(week.end),
        "so_far": week.so_far,
        "title": title,
        "source": kept["source"] if kept else "plain",
        "slides": slides,
    }


def picture(conn: Conn, user, week: Week, slide_id: str):
    """(where the file's row is, its path) of a slide this person is shown, or 404."""
    story = show(conn, user, week, own=False)
    if not any(s["id"] == slide_id and "image" in s for s in story["slides"]):
        raise ApiError(404)
    kept = stored(conn, week)
    items = kept["items"] if kept else collect(conn, week)
    shown = policy.active_members(conn, week.group["id"]) - policy.hidden(conn, user.id)
    if slide_id == "missed":
        item = _missed(conn, user, week, items, shown)
    else:
        item = next(i for i in items if i["id"] == slide_id)
    return item["type"], _source(conn, week.group["id"], item)["file"]


def words(conn: Conn, user, id: str) -> tuple[str, str]:
    """ "<group>:<week>:<slide>": the sentence on that slide, or "title" for the title."""
    group_id, _, rest = id.partition(":")
    week_start, _, slide_id = rest.partition(":")
    story = show(conn, user, find_week(conn, user, group_id, week_start))
    if slide_id == "title":
        return f"{story['name']}. {story['title']}", "en"
    for slide in story["slides"]:
        if slide["id"] == slide_id:
            return slide["line"], "en"
    raise ApiError(404)

"""HTTP routes (CONTRACTS 2, T10 rows).

Only the latest week, only for those who were in the group that week, only for 7 days.
Anything else is 404. Nothing here says who reacted or who sent nothing.
"""

from __future__ import annotations

import asyncio
import json
import weakref

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse, Response

from koodu import ai, clock, config, db, i18n, limits, media, policy, stream, words
from koodu.ai import make
from koodu.auth import User, current_user
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.features.wrapped import story
from koodu.features.wrapped.jobs import KEPT
from koodu.languages import LANGUAGES

router = APIRouter()

NO_STORE = {"Cache-Control": "no-store"}
# One narration is made at a time, so two taps at once do not pay twice.
_making: weakref.WeakValueDictionary[str, asyncio.Lock] = weakref.WeakValueDictionary()


def _latest(conn: Conn, user: User, group_id: str):
    if not policy.can_see(conn, user.id, "wrapped", group_id):
        raise ApiError(404)
    row = conn.execute(
        "SELECT * FROM wrapped WHERE group_id = ? ORDER BY week_start DESC LIMIT 1", (group_id,)
    ).fetchone()
    if row["built_at"] <= clock.iso(clock.now(user.world_id) - KEPT):
        raise ApiError(404)
    return row


def _slides(conn: Conn, user: User, row, lang: str) -> list[dict]:
    """The stored slides as this person may see them now: blocked people, people who have
    left and photos that are gone are left out."""
    shown = policy.active_members(conn, row["group_id"]) - policy.hidden(conn, user.id)

    def filled(item: dict) -> dict | None:
        photo = conn.execute(
            "SELECT p.owner_id, p.caption, u.name, u.handle FROM photo p"
            " JOIN app_user u ON u.id = p.owner_id WHERE p.id = ? AND p.file IS NOT NULL",
            (item["photo_id"],),
        ).fetchone()
        if photo is None or photo["owner_id"] not in shown:
            return None
        out = {"photo_id": item["photo_id"], "name": photo["name"] or photo["handle"]}
        if "type" in item:
            out = {"type": item["type"], **out}
            if photo["caption"]:
                out["caption"] = photo["caption"]
        if "title_key" in item:
            out["title"] = i18n.text(lang, item["title_key"])
        elif "title" in item:
            out["title"] = item["title"]
        for count in ("laughs", "hearts"):
            if item.get(count):
                out[count] = item[count]
        return out

    slides = []
    for slide in json.loads(row["slides_json"]):
        if "photo_id" in slide:
            if found := filled(slide):
                slides.append(found)
        elif slide["type"] == "summary":
            rows = [found for item in slide["rows"] if (found := filled(item))]
            slides.append({"type": "summary", "rows": rows})
        else:
            slides.append(slide)
    return slides


@router.get("/wraps")
def wraps(user: User = Depends(current_user)):
    """One line for each of the caller's groups, those with a wrap first and newest first.
    `quiet`: the latest wrap has no photos. `so_far`: the week still going on, if anything
    has happened in it."""
    with db.read() as conn:
        groups = conn.execute(
            "SELECT g.id, g.name, g.tz, g.world_id FROM grp g JOIN member m ON m.group_id = g.id"
            " WHERE m.user_id = ? AND m.left_at IS NULL AND m.removed = 0"
            " ORDER BY m.joined_at, m.rowid",
            (user.id,),
        ).fetchall()
        out = []
        for group in groups:
            item = {
                "group_id": group["id"],
                "name": group["name"],
                "week_start": None,
                "ready": False,
                "quiet": False,
                "title": None,
                "source": None,
                "so_far": None,
            }
            try:
                row = _latest(conn, user, group["id"])
            except ApiError:
                row = None
            if row:
                slides = _slides(conn, user, row, user.lang)
                item["week_start"] = row["week_start"]
                item["ready"] = True
                item["quiet"] = not any("photo_id" in slide for slide in slides)
                item |= _card(conn, user, group["id"], row["week_start"])
            now_going = _card(conn, user, group["id"], story.this_week(group))
            if now_going["count"]:
                item["so_far"] = now_going
            out.append(item)
    return sorted(out, key=lambda item: item["week_start"] or "", reverse=True)


def _card(conn: Conn, user: User, group_id: str, week_start: str) -> dict:
    found = story.show(conn, user, story.find_week(conn, user, group_id, week_start), own=False)
    pictured = [s["image"] for s in found["slides"] if "image" in s]
    return {
        "week_start": week_start,
        "title": found["title"],
        "source": found["source"],
        "image": pictured[0] if pictured else None,
        "count": len(found["slides"]),
    }


async def _write(user: User, g: str, week_start: str | None) -> None:
    """Have the finished week written once, for the whole group."""
    lock = _making.setdefault(f"story:{g}", asyncio.Lock())
    async with lock:
        with db.write() as conn:
            week = story.find_week(conn, user, g, week_start)
            kept = story.stored(conn, week)
            # A sample is written again once there is a real writer.
            if week.so_far or (kept and not (kept["source"] == "fake" and ai._live())):
                return
            items = story.collect(conn, week)
            facts, spare = story.spare(conn, week, items)
            if not facts:
                return
            try:
                limits.take(conn, "ask_ai", user.id)
            except ApiError:
                return  # the plain words are shown
        ctx = ai.Ctx("text", user.id, user.world_id)
        made = await make.wrap_story(facts, spare, ctx)
        if made.source == "fallback":
            return  # tried again another time
        with db.write() as conn:
            story.keep(conn, week, items, made.value, made.source)


@router.get("/groups/{g}/wrap-story")
async def wrap_story(g: str, week: str | None = None, user: User = Depends(current_user)):
    """`week` is a week_start from GET /wraps; without it, the latest finished week.
    source: sarvam | fake (a sample) | plain (Koodu's own fixed sentences)."""
    await _write(user, g, week)
    with db.read() as conn:
        return story.show(conn, user, story.find_week(conn, user, g, week))


@router.get("/groups/{g}/wrap-story/{week}/image/{slide}")
def story_image(g: str, week: str, slide: str, user: User = Depends(current_user)):
    with db.read() as conn:
        kind, file = story.picture(conn, user, story.find_week(conn, user, g, week), slide)
        if kind != "photo":
            return media.reply(conn, file)
    try:
        data = (config.settings().data / file).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    return Response(data, media_type="image/webp", headers=media.HEADERS)


words.register("wrap", story.words)


@router.get("/groups/{g}/wrapped")
def wrapped(g: str, user: User = Depends(current_user)):
    with db.read() as conn:
        row = _latest(conn, user, g)
        return {
            "week_start": row["week_start"],
            "pinned": bool(row["pinned"]),
            "slides": _slides(conn, user, row, user.lang),
        }


@router.get("/groups/{g}/wrapped/image/{p}")
def image(g: str, p: str, user: User = Depends(current_user)):
    with db.read() as conn:
        slides = _slides(conn, user, _latest(conn, user, g), user.lang)
        shown = {s.get("photo_id") for slide in slides for s in [slide, *slide.get("rows", [])]}
        if p not in shown:
            raise ApiError(404)
        file = conn.execute("SELECT file FROM photo WHERE id = ?", (p,)).fetchone()["file"]
    try:
        data = (config.settings().data / file).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    return Response(data, media_type="image/webp", headers=NO_STORE)


def _line(slide: dict, lang: str) -> str:
    """What is read aloud for a slide."""
    type = slide["type"]
    if type == "intro":
        return i18n.text(lang, "wrapped.intro")
    if type == "person":
        head = i18n.text(lang, "wrapped.person", {"name": slide["name"]})
        return f"{head}. {slide['title']}"
    if type == "plant":
        stage = i18n.text(lang, f"core.stage.{slide['to_stage']}")
        return f"{i18n.text(lang, 'wrapped.plant')}. {stage}"
    if type == "summary":
        return i18n.text(lang, "wrapped.bye")
    return f"{i18n.text(lang, f'wrapped.{type}')}. {slide['name']}"


@router.get("/groups/{g}/wrapped/audio/{n}")
async def audio(g: str, n: int, lang: str = "en", user: User = Depends(current_user)):
    """n counts the slides of GET /wrapped from 0. Made on the first tap, then cached."""
    with db.read() as conn:
        slides = _slides(conn, user, _latest(conn, user, g), lang)
    if lang not in LANGUAGES or not 0 <= n < len(slides):
        raise ApiError(404)
    text = _line(slides[n], lang)
    lock = _making.setdefault(f"{lang}:{text}", asyncio.Lock())
    async with lock:
        ctx = ai.Ctx("wrapped_audio", user.id, user.world_id)
        result = await ai.speak(text, lang, "wrapped_audio", ctx)
    if result.value is None:
        raise ApiError(404)
    return FileResponse(
        config.settings().data / result.value, media_type="audio/wav", headers=NO_STORE
    )


@router.post("/groups/{g}/wrapped/pin", status_code=204)
def pin(g: str, user: User = Depends(current_user)):
    """ "Send to group": it shows on top of the group's snaps. No push."""
    with db.write() as conn:
        week = _latest(conn, user, g)["week_start"]
        conn.execute(
            "UPDATE wrapped SET pinned = 1 WHERE group_id = ? AND week_start = ?", (g, week)
        )
        viewers = {
            row["user_id"]
            for row in conn.execute(
                "SELECT user_id FROM wrapped_viewer WHERE group_id = ? AND week_start = ?",
                (g, week),
            )
        } & policy.active_members(conn, g)
        stream.hint(viewers, "wrapped", g)

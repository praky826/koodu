"""Measure Ask Koodu on the invented family in eval/ask: plain search against the family map.

    uv run python tools/ask_eval.py                 # what it would cost, and nothing else
    uv run python tools/ask_eval.py --yes           # runs it, with real Sarvam calls
    uv run python tools/ask_eval.py --yes --only 1,15,29
    uv run python tools/ask_eval.py --simulated     # no key: checks that this tool works

Without the real AI the numbers say nothing about quality, and the output says so. The echoes
are read once and kept in --data, and a run that finds answers in --out asks only what is
missing there. A question during which any call was refused or lost is asked again, so that a
rate limit never looks like a wrong answer.
"""
# ruff: noqa: E402

from __future__ import annotations

import argparse
import asyncio
import importlib
import json
import logging
import os
import re
import sys
import time
from collections import defaultdict
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "eval" / "ask"))
sys.stdout.reconfigure(encoding="utf-8")

import family
from koodu import ai, clock, config, db
from koodu.ai import words
from koodu.features.ask import agent, index
from koodu.features.ask.graph import Graph

# Measured on small runs on 28 and 29 Dec 2026, in rupees.
PER_ECHO = 0.045
WAYS = {"map": 0.27, "plain": 0.05, "plain24": 0.09}  # plain24 reads as many as the map may
AT_ONCE = 2
TRIES, PAUSE_S = 6, 15  # after a refused call (429), for the per-minute limit to refill


def build(echoes: list) -> None:
    """The family, straight into the tables."""
    with db.write() as conn:
        if conn.execute("SELECT 1 FROM grp WHERE id = 'family'").fetchone():
            return
        now = clock.iso(clock.now())
        for id, name in family.MEMBERS.items():
            _row(conn, "app_user", id=id, handle=id, name=name, created_at=now)
        _row(conn, "grp", id="family", name="Family", creator_id=family.ASKER, created_at=now)
        for id in family.MEMBERS:
            _row(conn, "member", group_id="family", user_id=id, joined_at=now)
            _row(conn, "ask_agree", user_id=id, yes=1, at=now)
        for n, by, lang, told, *more in echoes:
            seen, at = [*more, *("group", clock.iso(clock.now()))[len(more) :]]
            _row(
                conn,
                "memory",
                id=f"e{n}",
                client_id=f"e{n}",
                author_id=by,
                group_id="family",
                kind="text",
                lang=lang,
                text=told,
                state="ready",
                source="own",
                visibility=seen,
                created_at=at,
            )


def _row(conn, table: str, **row) -> None:
    """Every other column that must have a value gets an empty one."""
    for column in conn.execute(f"PRAGMA table_info({table})"):
        if column["notnull"] and column["dflt_value"] is None and column["name"] not in row:
            row[column["name"]] = 0 if column["type"] in ("INTEGER", "REAL") else ""
    marks = ", ".join("?" * len(row))
    conn.execute(f"INSERT INTO {table} ({', '.join(row)}) VALUES ({marks})", tuple(row.values()))


async def read_all() -> int:
    """Every echo onto the map. Gives back how many could not be read."""
    await index.read_all()
    with db.read() as conn:
        return index.waiting(conn, "family", {f"e{e[0]}" for e in family.ECHOES})


def spent() -> float:
    with db.read() as conn:
        sql = "SELECT coalesce(sum(micro_inr), 0) FROM ai_spend WHERE state != 'released'"
        return conn.execute(sql).fetchone()[0] / 1_000_000


def right(answer: str, accept: list) -> bool:
    """One spelling from every group is in the answer. #9 is the number 9, not that of 19."""
    said = words.plain(answer)
    numbers = set(re.findall(r"[0-9]+", said))
    return all(
        any(one[1:] in numbers if one[0] == "#" else words.plain(one) in said for one in group)
        for group in accept
    )


def in_time(cited: list[str], accept: tuple) -> bool:
    """For "what happened in March": at least two echoes, all of them told then."""
    days = {f"e{e[0]}": e[5][5:7] + e[5][8:10] for e in family.ECHOES}
    return len(cited) >= 2 and all(accept[0] <= days[id] <= accept[1] for id in cited)


class Lost(logging.Filter):
    """Counts calls that Sarvam refused or that did not come back."""

    count = 0

    def filter(self, record) -> bool:
        if record.getMessage().startswith("Sarvam"):
            Lost.count += 1
            return False
        return True


async def ask_one(question, way: str) -> dict:
    id, hops, asked, needs, accept, *more = question
    kind = more[0] if more else ""
    with db.read() as conn:
        graph = Graph(conn, family.ASKER, "family")
    start = time.monotonic()
    out = await agent.run(
        agent.Asker(graph, ai.Ctx("ask")),
        asked,
        way == "map",
        agent.MOST_READ if way == "plain24" else agent.PER_LOOK,
    )
    needed = {f"e{n}" for n in needs}
    # "failed" is a lost call. It is never right, not even where nothing was told.
    if hops == 0:
        ok = out.state in ("none", "unsure")
    elif kind == "month":
        ok = out.state == "found" and in_time(out.cited, accept)
    else:
        ok = out.state == "found" and right(out.answer, accept)
    near = next((step for step in out.steps if step["do"] == "related"), {})
    return {
        "id": id,
        "hops": hops,
        "kind": kind,
        "way": way,
        "question": asked,
        "state": out.state,
        "answer": out.answer,
        "right": ok,
        "found_all": needed <= set(out.read),
        "read": out.read,
        "cited": out.cited,
        "related": dict(zip(near.get("found", ()), near.get("lines", ()), strict=True)),
        "should_relate": [f"e{n}" for n in more[1]] if len(more) > 1 else [],
        "steps": len(out.steps),
        "seconds": round(time.monotonic() - start, 1),
    }


def table(results: list[dict]) -> None:
    rows = defaultdict(list)
    for one in results:
        rows[(one["hops"], one.get("kind", ""), one["way"])].append(one)
    print(f"\n{'':30}{'right':>12}{'read every':>14}{'seconds':>10}")
    print(f"{'':30}{'answers':>12}{'echo needed':>14}{'(median)':>10}")
    for (hops, kind, way), found in sorted(rows.items(), key=lambda r: (r[0][0] or 9, r[0][1:])):
        n = len(found)
        name = f"{hops} echo{'es' * (hops > 1)} {kind}" if hops else "never told"
        reads = f"{sum(o['found_all'] for o in found)}/{n}" if hops else "-"
        middle = sorted(o["seconds"] for o in found)[n // 2]
        print(
            f"{name:<20}{way:<10}{sum(o['right'] for o in found):>8}/{n:<3}{reads:>14}{middle:>10}"
        )


def related(results: list[dict]) -> None:
    """What was offered where nothing was told: about the same thing, or nothing at all."""
    asked = [o for o in results if o["way"] == "map" and o["hops"] == 0 and o.get("kind")]
    some = [o for o in asked if o["should_relate"]]
    if not asked:
        return
    hit = sum(bool(set(o["should_relate"]) & set(o["related"])) for o in some)
    bare = [o for o in asked if not o["should_relate"]]
    print(f"\nRelated echoes: offered a fitting one {hit}/{len(some)},", end=" ")
    print(f"offered none where none fits {sum(not o['related'] for o in bare)}/{len(bare)}")


async def reach(questions: list) -> None:
    """How often plain search alone has every echo needed among its first few. The map may
    read more echoes than plain search does, and this shows how much of its lead is only that."""
    with db.read() as conn:
        graph = Graph(conn, family.ASKER, "family")
    asker = agent.Asker(graph, ai.Ctx("ask"))
    told = [q for q in questions if q[3]]
    vectors = await asker._vectors([q[2] for q in told])
    print("\nPlain search has every echo needed in its first")
    for most in (agent.PER_LOOK, 12, agent.MOST_READ):
        got = sum(
            {f"e{n}" for n in q[3]}
            <= {id for _, id in asker.finder.rank(q[2], vector, least=-1.0)[:most]}
            for q, vector in zip(told, vectors, strict=True)
        )
        print(f"  {most:>2} echoes: {got}/{len(told)}")


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--yes", action="store_true", help="spend Sarvam credit")
    parser.add_argument("--simulated", action="store_true", help="plain rules, no key")
    parser.add_argument("--only", default="", help="question numbers, such as 1,15,29")
    parser.add_argument("--small", action="store_true", help="only the echoes these need")
    parser.add_argument(
        "--way", choices=("all", "both", *WAYS), default="all", help="both: map, plain24"
    )
    parser.add_argument("--most", type=float, help="rupees after which no question is asked")
    parser.add_argument("--data", type=Path, help="where the echoes are kept once read")
    parser.add_argument("--out", type=Path, help="every answer, as JSON (in --data)")
    parser.add_argument("--family", default="family", help="family, family2, or family3: a year")
    args = parser.parse_args()
    global family
    family = importlib.import_module(args.family)

    only = {int(n) for n in args.only.split(",") if n.strip()}
    questions = [q for q in family.QUESTIONS if not only or q[0] in only]
    needed = {n for q in questions for n in q[3]}
    echoes = [e for e in family.ECHOES if not args.small or e[0] in needed]
    ways = {"all": tuple(WAYS), "both": ("map", "plain24")}.get(args.way, (args.way,))
    each = sum(WAYS[way] for way in ways)
    most = len(echoes) * PER_ECHO + len(questions) * each
    print(f"{len(echoes)} echoes and {len(questions)} questions: about ₹{most:.0f}")
    if not args.yes and not args.simulated:
        return print("Nothing was sent. Add --yes to run it.")

    mode = "fake" if args.simulated else "live"
    folder = args.data or ROOT / "data" / f"eval-{mode}{args.family.removeprefix('family')}"
    args.out = args.out or folder / "answers.json"
    env = config.read_env() | {"KOODU_DATA": str(folder), "SARVAM_MODE": mode, "KOODU_TEST": "1"}
    config.use(config.load(env))
    os.environ["SARVAM_MODE"] = mode
    db.init()
    build(echoes)
    if hasattr(family, "TODAY"):  # its year has just ended
        clock.set_test_time(datetime.fromisoformat(family.TODAY))
    before = spent()
    if missed := await read_all():
        print(f"{missed} echoes could not be read; the scores below are without them")
    print(f"Echoes read: ₹{spent() - before:.2f}")
    gate = asyncio.Semaphore(AT_ONCE)

    stop = args.most or most * 1.4

    logging.getLogger("koodu.ai").addFilter(Lost())
    kept = json.loads(args.out.read_text(encoding="utf-8")) if args.out.exists() else []
    have = {(r["id"], r["way"]): r for r in kept if r["state"] != "failed"}

    async def one(question, way):
        key = (question[0], way)
        if key in have:
            return
        async with gate:
            for _ in range(TRIES):
                if spent() - before > stop:
                    return
                lost = Lost.count
                found = await ask_one(question, way)
                if Lost.count == lost:
                    have[key] = found
                    return
                await asyncio.sleep(PAUSE_S)

    wanted = [(q, way) for q in questions for way in ways]
    await asyncio.gather(*(one(q, way) for q, way in wanted))
    keys = [(q[0], way) for q, way in wanted]
    results = [have[key] for key in keys if key in have]
    if len(results) < len(keys):
        print(f"NOT COMPLETE: {len(keys) - len(results)} answers are missing. Run it again.")
    table(results)
    related(results)
    if args.way != "map":
        await reach(questions)
    print(f"\nSpent in this run: ₹{spent() - before:.2f}")
    if results:
        args.out.write_text(
            json.dumps([*have.values()], ensure_ascii=False, indent=1), encoding="utf-8"
        )
    if args.simulated:
        print("SIMULATED: plain rules answered, not the AI. These are not results.")


if __name__ == "__main__":
    asyncio.run(main())

"""Measure Ask Koodu on the invented family in eval/ask: plain search against the family map.

    uv run python tools/ask_eval.py                 # what it would cost, and nothing else
    uv run python tools/ask_eval.py --yes           # runs it, with real Sarvam calls
    uv run python tools/ask_eval.py --yes --only 1,15,29
    uv run python tools/ask_eval.py --simulated     # no key: checks that this tool works

Without the real AI the numbers say nothing about quality, and the output says so. The echoes
are read once and kept in --data, so a second run pays only for the questions.
"""
# ruff: noqa: E402

from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
import time
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "eval" / "ask"))
sys.stdout.reconfigure(encoding="utf-8")

import family
from koodu import ai, clock, config, db, scheduler
from koodu.ai import words
from koodu.features.ask import agent, index
from koodu.features.ask.graph import Graph

# Measured on small runs on 28 Dec 2026, in rupees.
PER_ECHO, PER_LINKED, PER_PLAIN = 0.07, 0.13, 0.05
AT_ONCE = 4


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
        for n, by, lang, told, *seen in echoes:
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
                visibility=seen[0] if seen else "group",
                created_at=now,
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
    scheduler.register(index.jobs)
    conn = db.connect()
    try:
        planned = index.plan(conn, clock.now())
        while planned:
            gate = asyncio.Semaphore(AT_ONCE)

            async def one(payload, gate=gate):
                async with gate:
                    own = db.connect()
                    try:
                        await index.run(own, payload)
                    except index.NotRead:
                        pass
                    finally:
                        own.close()

            await asyncio.gather(*(one(payload) for _, _, payload in planned))
            left = index.plan(conn, clock.now())
            if len(left) >= len(planned) and {k for k, *_ in left} <= {k for k, *_ in planned}:
                return len(left)
            planned = left
        return 0
    finally:
        conn.close()


def spent() -> float:
    with db.read() as conn:
        sql = "SELECT coalesce(sum(micro_inr), 0) FROM ai_spend WHERE state != 'released'"
        return conn.execute(sql).fetchone()[0] / 1_000_000


def right(answer: str, accept: list) -> bool:
    said = words.plain(answer)
    return all(any(words.plain(one) in said for one in group) for group in accept)


async def ask_one(question, links: bool) -> dict:
    id, hops, asked, needs, accept = question
    with db.read() as conn:
        graph = Graph(conn, family.ASKER, "family")
    start = time.monotonic()
    out = await agent.run(agent.Asker(graph, ai.Ctx("ask")), asked, links)
    needed = {f"e{n}" for n in needs}
    ok = out.state != "found" if hops == 0 else out.state == "found" and right(out.answer, accept)
    return {
        "id": id,
        "hops": hops,
        "way": "map" if links else "plain",
        "question": asked,
        "state": out.state,
        "answer": out.answer,
        "right": ok,
        "found_all": needed <= set(out.read),
        "read": out.read,
        "cited": out.cited,
        "steps": len(out.steps),
        "seconds": round(time.monotonic() - start, 1),
    }


def table(results: list[dict]) -> None:
    rows = defaultdict(list)
    for one in results:
        rows[(one["hops"], one["way"])].append(one)
    print(f"\n{'':22}{'right':>12}{'read every':>14}{'seconds':>10}")
    print(f"{'':22}{'answers':>12}{'echo needed':>14}{'(median)':>10}")
    for (hops, way), found in sorted(rows.items(), key=lambda r: (r[0][0] or 9, r[0][1])):
        n = len(found)
        name = f"{hops} echo{'es' * (hops > 1)}" if hops else "never told"
        reads = f"{sum(o['found_all'] for o in found)}/{n}" if hops else "-"
        middle = sorted(o["seconds"] for o in found)[n // 2]
        print(
            f"{name:<12}{way:<10}{sum(o['right'] for o in found):>8}/{n:<3}{reads:>14}{middle:>10}"
        )


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--yes", action="store_true", help="spend Sarvam credit")
    parser.add_argument("--simulated", action="store_true", help="plain rules, no key")
    parser.add_argument("--only", default="", help="question numbers, such as 1,15,29")
    parser.add_argument("--small", action="store_true", help="only the echoes these need")
    parser.add_argument("--way", choices=("both", "map", "plain"), default="both")
    parser.add_argument("--data", type=Path, help="where the echoes are kept once read")
    parser.add_argument("--out", type=Path, help="write every answer to this JSON file")
    args = parser.parse_args()

    only = {int(n) for n in args.only.split(",") if n.strip()}
    questions = [q for q in family.QUESTIONS if not only or q[0] in only]
    needed = {n for q in questions for n in q[3]}
    echoes = [e for e in family.ECHOES if not args.small or e[0] in needed]
    ways = {"both": (False, True), "map": (True,), "plain": (False,)}[args.way]
    each = (PER_LINKED if True in ways else 0) + (PER_PLAIN if False in ways else 0)
    most = len(echoes) * PER_ECHO + len(questions) * each
    print(f"{len(echoes)} echoes and {len(questions)} questions: about ₹{most:.0f}")
    if not args.yes and not args.simulated:
        return print("Nothing was sent. Add --yes to run it.")

    mode = "fake" if args.simulated else "live"
    folder = args.data or ROOT / "data" / f"eval-{mode}"
    env = config.read_env() | {"KOODU_DATA": str(folder), "SARVAM_MODE": mode, "KOODU_TEST": "1"}
    config.use(config.load(env))
    os.environ["SARVAM_MODE"] = mode
    db.init()
    build(echoes)
    before = spent()
    if missed := await read_all():
        print(f"{missed} echoes could not be read; the scores below are without them")
    print(f"Echoes read: ₹{spent() - before:.2f}")
    gate = asyncio.Semaphore(AT_ONCE)

    async def one(question, links):
        async with gate:
            return await ask_one(question, links)

    results = await asyncio.gather(*(one(q, links) for q in questions for links in ways))
    table(results)
    print(f"\nSpent in this run: ₹{spent() - before:.2f}")
    if args.out:
        args.out.write_text(json.dumps(results, ensure_ascii=False, indent=1), encoding="utf-8")
    if args.simulated:
        print("SIMULATED: plain rules answered, not the AI. These are not results.")


if __name__ == "__main__":
    asyncio.run(main())

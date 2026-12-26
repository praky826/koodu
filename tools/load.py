"""Load check for R28: N open apps at once. Reads under 500 ms at p95 and no 5xx.

    uv run python tools/load.py --url http://localhost:8000 --people 100 --seconds 180

It signs up its own people, so point it at a throwaway copy, never at the real one:
the accounts, groups and photos stay behind. --url must equal KOODU_ORIGIN.

Each person does what the web app does (web/src/live.tsx and the screens):
  - loads the page and its files once, then holds GET /api/stream open
  - every 15 s, and on every hint, asks /api/sync and what the open screen shows
  - moves between My groups, a group, its Snaps and Stories every 20 to 60 s
  - sends photos, opens them, reacts, replies, marks tasks, joins calls

Exit 0 only if reads were under 500 ms at p95, with no 5xx, no dropped or timed-out
request and no refusal the app would not get (which would mean the load was not real).
"""

from __future__ import annotations

import argparse
import asyncio
import io
import json
import random
import re
import secrets
import ssl
import sys
import time
from collections import Counter, defaultdict
from urllib.parse import urlsplit

import httpx
from PIL import Image

POLL_S = 15  # web/src/live.tsx POLL_MS
BEAT_S = 10  # web/src/features/calls/Overlay.tsx BEAT_MS
LIMIT_MS = 500  # R28
FAMILY, FRIENDS = 8, 5  # everyone is in one family group and one friends group
# How many of the open apps are on each screen.
SCREENS = {"home": 35, "group": 45, "snaps": 12, "stories": 8}
PHOTO_EVERY_S = 150  # on average, per person


class Stats:
    def __init__(self):
        self.reads: dict[str, list[float]] = defaultdict(list)
        self.writes: list[float] = []
        self.page: list[float] = []
        self.server_errors: Counter[str] = Counter()
        self.failures: Counter[str] = Counter()  # no answer at all
        self.refused: Counter[str] = Counter()  # an answer the app would not get
        self.sent = Counter()
        self.streams_up = 0
        self.stream_drops = 0
        self.hints = 0
        self.lag = 0.0


def label(method: str, path: str) -> str:
    path = re.sub(r"[0-9a-f]{16,}|[A-Za-z0-9_-]{22}", "{id}", path.split("?")[0])
    return f"{method} {path}"


class Person:
    def __init__(self, url: str, stats: Stats, verify, number: int, run: str):
        self.stats = stats
        self.handle = f"load{run}{number}"
        self.pin = f"{secrets.randbelow(10**6):06d}"
        self.client = httpx.AsyncClient(
            base_url=url,
            headers={"Origin": url},
            timeout=30,
            verify=verify,
            trust_env=urlsplit(url).hostname not in ("localhost", "127.0.0.1"),
            # A browser opens six connections to one site; the stream holds one.
            limits=httpx.Limits(max_connections=6, max_keepalive_connections=6),
        )
        self.id = ""
        self.groups: list[str] = []
        self.screen = ("home", None)
        self.plant_open = False
        self.viewing = False
        self.tasks: set[asyncio.Task] = set()
        self.stopping = False

    # --- requests -----------------------------------------------------------------------

    async def call(self, method: str, path: str, *, ok=(), **kwargs) -> httpx.Response | None:
        """One request under /api, counted. `ok` lists 4xx answers the app also gets."""
        name = label(method, path)
        begin = time.perf_counter()
        try:
            response = await self.client.request(method, f"/api{path}", **kwargs)
        except httpx.HTTPError as error:
            self.stats.failures[f"{name} {type(error).__name__}"] += 1
            return None
        took = (time.perf_counter() - begin) * 1000
        if method == "GET":
            self.stats.reads[name].append(took)
        else:
            self.stats.writes.append(took)
        if response.status_code >= 500:
            self.stats.server_errors[f"{name} {response.status_code}"] += 1
        elif response.status_code >= 400 and response.status_code not in ok:
            self.stats.refused[f"{name} {response.status_code}"] += 1
        return response if response.is_success else None

    async def get(self, path: str, **kwargs):
        response = await self.call("GET", path, **kwargs)
        return None if response is None else response.json()

    async def post(self, path: str, body=None, **kwargs):
        return await self.call("POST", path, json=body, **kwargs)

    def spawn(self, coroutine) -> None:
        if self.stopping:
            coroutine.close()
            return
        task = asyncio.create_task(coroutine)
        self.tasks.add(task)
        task.add_done_callback(self.tasks.discard)

    # --- what the app shows -------------------------------------------------------------

    def loads(self) -> list[tuple[str, set[str]]]:
        """(path, hints that reload it) for this screen. Everything reloads on the poll."""
        name, g = self.screen
        out: list[tuple[str, set[str]]] = []
        if name == "home":
            out = [
                ("/groups", {"plant", "call", "call_end", "wrapped"}),
                ("/photos/pile", {"pile"}),
            ]
        elif name == "group":
            out = [
                (f"/groups/{g}", {"plant", "elder", "wrapped"}),
                (f"/groups/{g}/tasks", set()),
                (f"/groups/{g}/elder", {"elder", "snaps", "plant"}),
                (f"/photos/pile?group_id={g}", {"pile"}),
            ]
            if self.plant_open:
                out.append((f"/groups/{g}/plant", {"plant"}))
        elif name == "snaps":
            out = [
                (f"/groups/{g}", set()),
                (f"/groups/{g}/snaps", {"snaps", "elder"}),
                (f"/groups/{g}/wrapped", {"wrapped"}),
                (f"/photos/pile?group_id={g}", {"pile"}),
            ]
        else:  # stories: no camera button or pile there
            out = [("/stories/week", set())]
        return out

    async def load(self, path: str) -> None:
        # A group with no wrapped yet answers 404, as in the app.
        data = await self.get(path, ok=(404,) if path.endswith("/wrapped") else ())
        if not data or self.viewing:
            return
        if path.startswith("/photos/pile") and random.random() < 0.5:
            self.spawn(self.view([card["id"] for card in data][:5]))
        elif path.endswith("/snaps"):
            cards = [item["id"] for item in data["items"] if item["kind"] == "snap"]
            if cards and random.random() < 0.3:
                self.spawn(self.view([random.choice(cards)]))

    async def sync(self) -> None:
        data = await self.get("/sync")
        if data and data["inbox"] and random.random() < 0.2:
            await self.get("/inbox")
            await self.post("/inbox/read")

    async def refresh(self, hint: str) -> None:
        paths = [path for path, on in self.loads() if hint == "poll" or hint in on]
        await asyncio.gather(self.sync(), *(self.load(path) for path in paths))

    async def show(self) -> None:
        """A newly opened screen asks for everything on it."""
        await asyncio.gather(*(self.load(path) for path, _ in self.loads()))

    def go(self, rng=random) -> None:
        name = rng.choices(list(SCREENS), weights=list(SCREENS.values()))[0]
        g = rng.choice(self.groups) if name in ("group", "snaps") else None
        self.screen = (name, g)
        self.plant_open = name == "group" and rng.random() < 0.2

    # --- the open app -------------------------------------------------------------------

    async def open_app(self) -> None:
        begin = time.perf_counter()
        try:
            page = await self.client.get("/")
            files = re.findall(r'(?:src|href)="(/[^"]+\.[a-z0-9]+)"', page.text)
            answers = [page, *await asyncio.gather(*(self.client.get(f) for f in files))]
        except httpx.HTTPError as error:
            self.stats.failures[f"GET page {type(error).__name__}"] += 1
        else:
            self.stats.page.append((time.perf_counter() - begin) * 1000)
            for answer in answers:
                if answer.status_code >= 500:
                    self.stats.server_errors[f"GET page file {answer.status_code}"] += 1
                elif answer.status_code >= 400:
                    self.stats.refused[f"GET page file {answer.status_code}"] += 1
        await self.get("/me")
        self.go()
        self.spawn(self.listen())
        await asyncio.gather(self.sync(), self.show())
        self.spawn(self.every_poll())
        self.spawn(self.wander())
        self.spawn(self.photograph())

    async def listen(self) -> None:
        first = True
        while not self.stopping:
            try:
                # The server sends a keep-alive every 15 s.
                timeout = httpx.Timeout(30, read=40)
                async with self.client.stream("GET", "/api/stream", timeout=timeout) as answer:
                    if answer.status_code != 200:
                        counter = (
                            self.stats.server_errors
                            if answer.status_code >= 500
                            else self.stats.refused
                        )
                        counter[f"GET /stream {answer.status_code}"] += 1
                    else:
                        self.stats.streams_up += first
                        if not first:
                            self.spawn(self.refresh("poll"))
                        first = False
                        async for line in answer.aiter_lines():
                            if line.startswith("data: "):
                                self.on_hint(json.loads(line[6:]))
            except httpx.HTTPError:
                pass
            if not self.stopping:
                self.stats.stream_drops += 1
                await asyncio.sleep(3)  # what a browser's EventSource waits

    def on_hint(self, hint: dict) -> None:
        self.stats.hints += 1
        self.spawn(self.refresh(hint["type"]))
        if hint["type"] == "call":  # the ring asks which group it is
            self.spawn(self.get(f"/groups/{hint['group_id']}"))

    async def every_poll(self) -> None:
        due = time.monotonic() + random.uniform(0, POLL_S)
        while True:
            await asyncio.sleep(max(0, due - time.monotonic()))
            due += POLL_S
            self.stats.sent["polls"] += 1
            self.spawn(self.refresh("poll"))  # a slow answer does not delay the next poll

    async def wander(self) -> None:
        while True:
            await asyncio.sleep(random.uniform(20, 60))
            self.go()
            await self.show()
            name, g = self.screen
            if name == "group" and random.random() < 0.3:
                await self.do_task(g)
            elif name == "stories" and random.random() < 0.5:
                await self.love_a_story()

    async def photograph(self) -> None:
        while True:
            await asyncio.sleep(random.expovariate(1 / PHOTO_EVERY_S))
            await self.send_photo(random.choice(PICTURES))

    async def send_photo(self, picture: bytes) -> None:
        await self.get("/groups")  # the camera screen lists them
        kind = "snap" if random.random() < 0.25 else "instant"
        form = {"client_id": secrets.token_hex(16), "kind": kind, "no_reuse": "false"}
        if kind == "snap":
            form["group_id"] = random.choice(self.groups)
        if random.random() < 0.4:
            form["caption"] = "Chai on the balcony"
        files = {"file": ("photo.jpg", picture, "image/jpeg")}
        if await self.call("POST", "/photos", data=form, files=files):
            self.stats.sent["photos"] += 1

    async def view(self, ids: list[str]) -> None:
        if self.viewing:
            return
        self.viewing = True
        try:
            for photo in ids:
                opened = await self.post(f"/photos/{photo}/open", ok=(404, 410))
                if opened is None:
                    continue
                if await self.call("GET", f"/photos/{photo}/image", ok=(404,)):
                    self.stats.sent["opens"] += 1
                await asyncio.sleep(random.uniform(1, 4))
                gone = (404, 409, 410)
                if random.random() < 0.4:
                    await self.call(
                        "PUT",
                        f"/photos/{photo}/reactions",
                        json={"laugh": True, "heart": False},
                        ok=gone,
                    )
                if random.random() < 0.15:
                    await self.post(f"/photos/{photo}/reply", {"text": "So nice"}, ok=gone)
                await self.post(f"/photos/{photo}/close", ok=(404,))
        finally:
            self.viewing = False

    async def do_task(self, g: str) -> None:
        tasks = await self.get(f"/groups/{g}/tasks")
        left = [task["slot"] for task in tasks or [] if not task["done"]]
        if left and await self.post(f"/groups/{g}/tasks/{random.choice(left)}/done"):
            self.stats.sent["tasks done"] += 1

    async def love_a_story(self) -> None:
        week = await self.get("/stories/week")
        cards = [card for card in (week or {}).get("received", []) if not card["locked"]]
        if cards:
            story = random.choice(cards)["id"]
            await self.call("PUT", f"/stories/{story}/love", json={"on": True})

    async def talk(self, g: str, seconds: float) -> None:
        """Join the group's call, beat, leave."""
        if not await self.post(f"/groups/{g}/call"):
            return
        self.stats.sent["call joins"] += 1
        await self.get(f"/groups/{g}")
        end = time.monotonic() + seconds
        while time.monotonic() < end and not self.stopping:
            await asyncio.sleep(BEAT_S)
            await self.post(f"/groups/{g}/call/beat")
        await self.post(f"/groups/{g}/call/leave")

    async def close(self) -> None:
        self.stopping = True
        for task in list(self.tasks):
            task.cancel()
        await asyncio.gather(*self.tasks, return_exceptions=True)
        await self.client.aclose()


def make_picture(seed: int) -> bytes:
    """A 1280 x 960 JPEG about the size a phone sends (detail, so it does not shrink away)."""
    rng = random.Random(seed)
    coarse = Image.frombytes("RGB", (160, 120), rng.randbytes(160 * 120 * 3))
    fine = Image.frombytes("RGB", (640, 480), rng.randbytes(640 * 480 * 3))
    size = (1280, 960)
    picture = Image.blend(coarse.resize(size), fine.resize(size), 0.3)
    out = io.BytesIO()
    picture.save(out, "JPEG", quality=85)
    return out.getvalue()


PICTURES: list[bytes] = []


# --- setting up -------------------------------------------------------------------------


class SetupFailed(Exception):
    pass


async def need(person: Person, method: str, path: str, body=None):
    response = await person.call(method, path, json=body)
    if response is None:
        raise SetupFailed(f"{label(method, path)} did not work")
    return response.json() if response.content else None


async def gather_some(coroutines, at_once: int = 8):
    gate = asyncio.Semaphore(at_once)

    async def one(coroutine):
        async with gate:
            return await coroutine

    return await asyncio.gather(*(one(c) for c in coroutines))


async def sign_up(person: Person, number: int) -> None:
    body = {"handle": person.handle, "pin": person.pin, "adult": True}
    person.id = (await need(person, "POST", "/auth/signup", body))["id"]
    await need(person, "PATCH", "/me", {"name": f"Person {number}", "setup_done": True})


async def make_group(people: list[Person], name: str, kind: str) -> None:
    first = people[0]
    group = (await need(first, "POST", "/groups", {"name": name, "type": kind}))["id"]
    link = (await need(first, "POST", f"/groups/{group}/invites"))["url"]
    token = link.rsplit("/", 1)[1]
    for person in people[1:]:
        await need(person, "POST", f"/invites/{token}/accept")
    for person in people:
        person.groups.append(group)


async def set_up(people: list[Person]) -> list[list[Person]]:
    await gather_some(sign_up(person, n) for n, person in enumerate(people))
    families = [people[i : i + FAMILY] for i in range(0, len(people), FAMILY)]
    await gather_some(make_group(m, f"Family {n}", "family") for n, m in enumerate(families))
    # Friends come from different families, so the two circles differ.
    count = max(1, len(people) // FRIENDS)
    friends = [people[i::count] for i in range(count)]
    await gather_some(make_group(m, f"Friends {n}", "friends") for n, m in enumerate(friends))

    async def story(person: Person, others: list[Person]) -> None:
        for other, level in zip(others, ("closest", "close"), strict=False):
            body = {"person_id": other.id, "level": level}
            await need(person, "PUT", "/stories/circles", body)
        await need(person, "POST", "/stories", {"text": "We made rangoli together this morning."})

    tellers = [
        story(person, [o for o in family if o is not person])
        for family in families
        for person in family[::3]
    ]
    await gather_some(tellers)
    # Something to look at from the start.
    await gather_some((person.send_photo(random.choice(PICTURES)) for person in people[::3]), 4)
    return families


# --- the run ----------------------------------------------------------------------------


async def watch_lag(stats: Stats) -> None:
    """How late this script's own loop runs. Large values inflate the times measured."""
    while True:
        begin = time.monotonic()
        await asyncio.sleep(0.1)
        stats.lag = max(stats.lag, (time.monotonic() - begin - 0.1) * 1000)


async def calls(families: list[list[Person]], seconds: float) -> None:
    """One family in four rings once during the run, three people each."""

    async def ring(family: list[Person], delay: float) -> None:
        await asyncio.sleep(delay)
        g = family[0].groups[0]
        for person in family[:3]:
            person.spawn(person.talk(g, min(60, seconds / 2)))
            await asyncio.sleep(2)

    await asyncio.gather(*(ring(f, random.uniform(0, seconds / 2)) for f in families[::4]))


def p95(times: list[float]) -> float:
    return sorted(times)[int(len(times) * 0.95)] if times else 0.0


def report(stats: Stats, people: int) -> bool:
    reads = [t for times in stats.reads.values() for t in times]
    bad = sum(stats.server_errors.values())
    print(f"\n{'read':44} {'count':>7} {'p95 ms':>8} {'max ms':>8}")
    for name, times in sorted(stats.reads.items(), key=lambda item: -p95(item[1])):
        print(f"{name:44} {len(times):7} {p95(times):8.0f} {max(times):8.0f}")
    print(
        f"\npage and files per app: p95 {p95(stats.page):.0f} ms\n"
        f"writes: {len(stats.writes)}, p95 {p95(stats.writes):.0f} ms\n"
        f"done: {dict(stats.sent)}, hints received: {stats.hints}\n"
        f"streams opened: {stats.streams_up}/{people}, dropped: {stats.stream_drops}\n"
        f"this script's worst loop delay: {stats.lag:.0f} ms"
    )
    for title, found in (
        ("5xx", stats.server_errors),
        ("no answer", stats.failures),
        ("unexpected 4xx", stats.refused),
    ):
        for name, count in found.most_common(10):
            print(f"{title}: {count} x {name}")
    print(f"\nreads: {len(reads)}")
    print(f"p95 of reads: {p95(reads):.0f} ms (limit {LIMIT_MS})")
    print(f"5xx answers: {bad}")
    wrong = []
    if not reads:
        wrong.append("nothing was read")
    elif p95(reads) >= LIMIT_MS:
        wrong.append("reads are too slow")
    if bad:
        wrong.append("the server failed (5xx)")
    if stats.failures:
        wrong.append(f"{sum(stats.failures.values())} requests got no answer")
    if stats.refused:
        wrong.append(f"{sum(stats.refused.values())} requests were refused: not a real load")
    if stats.streams_up < people:
        wrong.append("not every app got its stream")
    print("R28 met" if not wrong else "R28 NOT met: " + "; ".join(wrong))
    return not wrong


async def main(args) -> bool:
    url = args.url.rstrip("/")
    stats = Stats()
    verify = ssl.create_default_context()  # made once: one per client is slow
    run = secrets.token_hex(3)
    people = [Person(url, stats, verify, n, run) for n in range(args.people)]
    PICTURES.extend(make_picture(n) for n in range(4))
    lag = None
    try:
        begin = time.monotonic()
        families = await set_up(people)
        # Setting up is not the load: only its failures count.
        stats.reads.clear()
        stats.writes.clear()
        stats.sent.clear()
        print(f"set up {len(people)} people in {time.monotonic() - begin:.0f} s", flush=True)

        lag = asyncio.create_task(watch_lag(stats))
        ramp = min(10.0, args.seconds / 4)

        async def open_later(person: Person, delay: float) -> None:
            await asyncio.sleep(delay)
            await person.open_app()

        for n, person in enumerate(people):
            person.spawn(open_later(person, ramp * n / len(people)))
        ringing = asyncio.create_task(calls(families, args.seconds))
        await asyncio.sleep(args.seconds)
        ringing.cancel()
    finally:
        if lag:
            lag.cancel()
        await asyncio.gather(*(person.close() for person in people))
    return report(stats, len(people))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--url", required=True, help="the server's KOODU_ORIGIN")
    parser.add_argument("--people", type=int, default=100)
    parser.add_argument("--seconds", type=int, default=180)
    arguments = parser.parse_args()
    if arguments.people < 2 or arguments.seconds < 1:
        parser.error("needs at least 2 people and 1 second")
    try:
        sys.exit(0 if asyncio.run(main(arguments)) else 1)
    except SetupFailed as error:
        sys.exit(f"R28 NOT checked: setting up failed, {error}")

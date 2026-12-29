"""The shared functions of CONTRACTS 4 and 5 that later tasks build on."""

import asyncio
import sys
import types
from datetime import timedelta

import pytest
from koodu import (
    ai,
    clock,
    db,
    events,
    i18n,
    languages,
    limits,
    notify_queue,
    plant,
    policy,
    scheduler,
    stream,
)
from koodu.errors import ApiError
from koodu.scheduler import Job


@pytest.fixture
def group(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    return make_group(amma, members=[appa])["id"], amma, appa


def rows(sql, *args):
    with db.read() as conn:
        return [dict(r) for r in conn.execute(sql, args)]


def test_events_keep_no_name_for_tasks_and_calls(group, fake_clock):
    gid, amma, _ = group
    fake_clock.set(clock.parse("2026-12-23T20:00:00Z"))  # already the 24th in India
    with db.write() as conn:
        events.record(conn, gid, "photo", amma.id, "p1")
        events.record(conn, gid, "task", amma.id, "t1")
        events.record(conn, gid, "call", amma.id, "c1")
    got = rows("SELECT kind, actor_id, ref_id, local_date FROM event ORDER BY id")
    assert [(r["kind"], r["actor_id"], r["ref_id"]) for r in got] == [
        ("photo", amma.id, "p1"),
        ("task", None, "t1"),
        ("call", None, None),
    ]
    assert {r["local_date"] for r in got} == {"2026-12-24"}
    with pytest.raises(ValueError), db.write() as conn:
        events.record(conn, gid, "opened", amma.id)


def test_a_push_is_stored_once_and_handed_over_after_commit(group, monkeypatch):
    gid, amma, appa = group
    seen = []

    def on_push(ids):
        seen.append((ids, len(rows("SELECT * FROM push_item"))))

    monkeypatch.setitem(
        sys.modules, "koodu.features.notify", types.SimpleNamespace(on_push=on_push)
    )
    with db.write() as conn:
        notify_queue.push(conn, "snap", {appa.id}, gid, {"name": "Amma"}, dedupe="s1")
        assert seen == []
    with db.write() as conn:
        notify_queue.push(conn, "snap", {appa.id}, gid, dedupe="s1")
    assert len(seen) == 1 and len(seen[0][0]) == 1 and seen[0][1] == 1
    assert rows("SELECT user_id, state FROM push_item") == [{"user_id": appa.id, "state": "queued"}]


def test_a_stream_hint_waits_for_the_commit(new_client):
    async def run():
        source = stream.events("u1")
        await anext(source)
        pending = asyncio.ensure_future(anext(source))
        with db.write():
            stream.hint({"u1"}, "pile")
            await asyncio.sleep(0.05)
            assert not pending.done()
        event = await asyncio.wait_for(pending, 2)
        await source.aclose()
        return event

    assert asyncio.run(run()) == 'data: {"type": "pile", "group_id": null}\n\n'


def test_recipients_and_visibility(group, make_user, make_group, seed):
    gid, amma, appa = group
    ravi = make_user("Ravi")
    second = make_group(amma, "Friends", "friends", members=[appa, ravi])["id"]
    with db.read() as conn:
        assert policy.recipients(conn, amma.id, [gid, second]) == {appa.id, ravi.id}
    seed("block", user_id=ravi.id, blocked_id=amma.id)
    with db.read() as conn:
        assert policy.recipients(conn, amma.id, [gid, second]) == {appa.id}
        assert policy.hidden(conn, amma.id) == {ravi.id}
        assert policy.can_see(conn, appa.id, "group", gid)
        assert not policy.can_see(conn, ravi.id, "group", gid)
        assert not policy.can_see(conn, appa.id, "photo", "nothing")
    seed("photo", id="p", owner_id=amma.id)
    seed("photo_view", photo_id="p", viewer_id=appa.id)
    with db.read() as conn:
        assert policy.can_see(conn, appa.id, "photo", "p")
        assert policy.can_see(conn, amma.id, "photo", "p")
        assert not policy.can_see(conn, ravi.id, "photo", "p")


def test_limits_count_and_refuse(new_client, fake_clock):
    with db.write() as conn:
        for _ in range(30):
            limits.take(conn, "reply", "someone")
    with pytest.raises(ApiError) as refused, db.write() as conn:
        limits.take(conn, "reply", "someone")
    assert refused.value.status == 429
    fake_clock.advance(minutes=1)
    with db.write() as conn:
        limits.take(conn, "reply", "someone")
    assert {name: most for name, (most, _) in limits.LIMITS.items()} == {
        "photo": 60,
        "reply": 30,
        "invite": 10,
        "call_start": 5,
        "call_tape": 6,
        "sandbox": 20,
        "elder_ring": 10,
        "voice": 30,
        "moment": 60,
        "memory": 30,
        "game": 10,
        "guess": 30,
        "topic": 40,
        "ask_person": 10,
        "ask_ai": 60,
    }


def test_the_plant_is_a_stub(group):
    gid, amma, _ = group
    with db.write() as conn:
        assert plant.add(conn, gid, amma.id, "photo") is None


@pytest.mark.covers("R1")
def test_languages_are_the_specs_23():
    all_ = languages.LANGUAGES.values()
    assert len(all_) == 23
    assert sum(x.set == "A" for x in all_) == 11 and sum(x.set == "B" for x in all_) == 12
    assert sum(x.call for x in all_) == 12
    assert languages.LANGUAGES["od"].sarvam == "od-IN"
    assert {x.code for x in all_ if x.rtl} == {"ks", "sd", "ur"}


@pytest.mark.covers("R1")
def test_missing_and_damaged_strings_show_english(monkeypatch):
    monkeypatch.setattr(
        i18n, "catalogue", lambda lang: {"notif.snap.1.title": "{nam} broke", "core.join": "Aao"}
    )
    assert i18n.text("hi", "notif.snap.1.title", {"name": "Amma"}) == "Amma sent a peek"
    assert i18n.text("hi", "notif.snap.2.title", {"name": "Amma"}) == "Fresh from Amma"
    assert i18n.text("hi", "core.join") == "Aao"
    assert i18n.text("hi", "core.close") == "Close"
    for key in ("task.f1.title", "question.q1", "elder.bye", "wrapped_title.1", "errors.gone"):
        assert i18n.english()[key]


@pytest.mark.covers("R26")
def test_the_gateway_fakes():
    ctx = ai.Ctx("dev")

    async def run():
        return (
            await ai.transcribe(b"", "en", ctx),
            await ai.speak("hi", "en", "dev", ctx),
            await ai.translate("hi", "en", "kn", "dev", ctx),
            await ai.titles([1, 2], "en", ctx),
            await ai.news([{"key": "call"}, {"key": "tasks", "n": 2}], "en", ctx),
            await ai.safe_to_read("UNSAFE words", ctx),
            await ai.faithful([], "INVENTED news", ctx),
            await ai.describe(b"", ctx),
        )

    results = asyncio.run(run())
    assert {r.source for r in results} == {"fake"}
    assert results[1].value is None and results[2].value == "[kn] hi"
    assert len(results[3].value) == 2
    assert results[4].value == "The family had a group call. The family finished 2 small tasks."
    assert (results[5].value, results[6].value) == (False, False)
    assert results[7].value == "a sample photo"
    assert ai.spend.hold("dev", 5, ctx)


def test_jobs_run_once_and_retry_three_times(new_client, fake_clock, monkeypatch):
    ran: list[str] = []
    monkeypatch.setattr(scheduler, "_jobs", {})

    def plan(name):
        return lambda conn, now: [] if conn.world_id else [(name, clock.parse(START), {"n": name})]

    START = clock.iso(clock.now())

    def fail(conn, payload):
        ran.append(payload["n"])
        raise RuntimeError("no")

    async def good(conn, payload):
        ran.append(payload["n"])

    scheduler.register(
        [
            Job("good", plan("good"), good),
            Job("bad", plan("bad"), fail),
            Job("dial", plan("dial"), fail, retry=False),
        ]
    )
    for _ in range(8):
        asyncio.run(scheduler.tick())
        fake_clock.advance(minutes=5)
    assert (ran.count("good"), ran.count("bad"), ran.count("dial")) == (1, 4, 1)
    assert {r["key"]: r["state"] for r in rows("SELECT key, state FROM job")} == {
        "good": "done",
        "bad": "failed",
        "dial": "failed",
    }


def test_jobs_see_their_own_world(make_world, fake_clock, monkeypatch):
    seen = {}
    monkeypatch.setattr(scheduler, "_jobs", {})

    def plan(conn, now):
        seen[conn.world_id] = now
        return []

    scheduler.register([Job("look", plan, lambda conn, payload: None)])
    world = make_world(offset_s=3600)
    asyncio.run(scheduler.tick_all())
    assert seen[world] - seen[None] == timedelta(hours=1)


def test_stopping_lets_a_running_job_finish(new_client, monkeypatch):
    monkeypatch.setattr(scheduler, "_jobs", {})
    done: list[bool] = []

    async def run():
        stop, started = asyncio.Event(), asyncio.Event()

        async def slow(conn, payload):
            started.set()
            await asyncio.sleep(0.2)
            done.append(True)

        scheduler.register([Job("slow", lambda c, now: [("slow", now, {})], slow)])
        loop = asyncio.create_task(scheduler.run(stop))
        await asyncio.wait_for(started.wait(), 5)
        stop.set()
        await asyncio.wait_for(loop, 5)

    asyncio.run(run())
    assert done == [True]
    assert rows("SELECT state FROM job") == [{"state": "done"}]


def test_wake_brings_an_extra_tick(new_client, fake_clock, monkeypatch):
    monkeypatch.setattr(scheduler, "_jobs", {})
    clock.reset()
    ticks: list[int] = []

    async def run():
        stop = asyncio.Event()
        scheduler.register([Job("count", lambda c, now: ticks.append(1) or [], None)])
        loop = asyncio.create_task(scheduler.run(stop))
        await asyncio.sleep(0.2)
        scheduler.wake(clock.now() + timedelta(seconds=0.2))
        await asyncio.sleep(1)
        stop.set()
        await asyncio.wait_for(loop, 5)

    asyncio.run(run())
    assert len(ticks) >= 2


def test_old_sessions_are_cleaned_and_a_deleted_world_leaves_nothing(
    make_world, make_user, make_group, seed, tick, fake_clock
):
    world = make_world()
    inside = make_user("Inside", world=world)
    make_group(inside)
    seed("ai_spend", id="s", feature="sandbox", user_id=inside.id, world_id=world, micro_inr=7)
    with db.write() as conn:
        conn.execute("DELETE FROM world WHERE id = ?", (world,))
    for table in ("app_user", "session", "grp", "member", "rate"):
        assert rows(f"SELECT * FROM {table}") == [], table
    assert rows("SELECT user_id, world_id, micro_inr FROM ai_spend") == [
        {"user_id": None, "world_id": None, "micro_inr": 7}
    ]
    make_user("Outside")
    fake_clock.advance(days=181)
    tick()
    assert rows("SELECT * FROM session") == []

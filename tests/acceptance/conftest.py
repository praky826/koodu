"""Shared fixtures for every check (CONTRACTS 11): the real app, a temporary
KOODU_DATA, a frozen fake clock and fakes only. .env is never read.

    def test_x(make_user, make_group, fake_clock):
        amma, appa = make_user("Amma"), make_user("Appa")
        group = make_group(amma, members=[appa])
        fake_clock.advance(60)
        assert amma.client.get(f"/api/groups/{group['id']}").status_code == 200

Also: new_client() (a signed-out browser), seed(table, **row), make_world(offset_s),
tick(world_id) and live_server (a real server on a free port, for streams).
"""

from __future__ import annotations

import asyncio
import os
import socket
import threading
import time
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta
from itertools import count

import pytest
import uvicorn
from fastapi.testclient import TestClient
from koodu import clock, config, db, scheduler, stream
from koodu.app import create_app
from koodu.ids import new_id

START = datetime(2026, 12, 23, 6, 30, tzinfo=UTC)  # a Wednesday, 12:00 in India
ORIGIN = os.environ.get("KOODU_ORIGIN") or "http://localhost:8000"
PIN = "482913"


def settings_for(data, origin: str = ORIGIN, **extra) -> config.Settings:
    env = {"KOODU_DATA": str(data), "KOODU_TEST": "1", "KOODU_ORIGIN": origin, **extra}
    return config.load(env)


class FakeClock:
    """Frozen until a test moves it."""

    def set(self, moment: datetime) -> None:
        clock.set_test_time(moment, frozen=True)

    def advance(self, seconds: float = 0, **kwargs) -> None:
        clock.advance(seconds + timedelta(**kwargs).total_seconds())

    def now(self) -> datetime:
        return clock.now()


@dataclass
class Account:
    client: TestClient
    me: dict

    @property
    def id(self) -> str:
        return self.me["id"]

    @property
    def handle(self) -> str:
        return self.me["handle"]


@pytest.fixture
def fake_clock():
    fake = FakeClock()
    fake.set(START)
    yield fake
    clock.reset()


@pytest.fixture
def settings(tmp_path) -> config.Settings:
    return settings_for(tmp_path / "data")


@pytest.fixture
def app(settings, fake_clock):
    return create_app(settings, run_scheduler=False)


@pytest.fixture
def new_client(app, settings):
    """A new browser with its own cookies. The first use starts the app."""
    headers = {"Origin": settings.origin}
    with TestClient(app, base_url=settings.origin, headers=headers):  # runs start-up once
        yield lambda: TestClient(app, base_url=settings.origin, headers=headers)


@pytest.fixture
def make_user(new_client):
    numbers = count(1)

    def make(
        name: str = "", *, lang: str = "en", tz: str = "Asia/Kolkata", world: str | None = None
    ):
        client = new_client()
        handle = f"{(name or 'person').lower().replace(' ', '')[:12]}{next(numbers)}"
        response = client.post(
            "/api/auth/signup",
            json={"handle": handle, "pin": PIN, "lang": lang, "tz": tz, "adult": True},
        )
        assert response.status_code == 200, response.text
        if world:
            with db.write() as conn:
                conn.execute(
                    "UPDATE app_user SET world_id = ? WHERE id = ?", (world, response.json()["id"])
                )
        patched = client.patch("/api/me", json={"name": name or handle, "setup_done": True})
        assert patched.status_code == 200, patched.text
        return Account(client, patched.json())

    return make


@pytest.fixture
def make_group():
    def make(owner: Account, name: str = "Family", type: str = "family", members=()) -> dict:
        response = owner.client.post("/api/groups", json={"name": name, "type": type})
        assert response.status_code == 200, response.text
        group = response.json()
        if members:
            link = owner.client.post(f"/api/groups/{group['id']}/invites").json()["url"]
            for member in members:
                joined = member.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept")
                assert joined.status_code == 200, joined.text
                group = joined.json() | {"is_creator": True}
            # They were always here: a test starts without the "someone is here" notices.
            with db.write() as conn:
                conn.execute(
                    "DELETE FROM push_item WHERE kind = 'joined' AND group_id = ?", (group["id"],)
                )
        return group

    return make


@pytest.fixture
def seed(new_client):
    """Put a row straight into a table (CONTRACTS 3)."""

    def insert(table: str, **row) -> None:
        columns = ", ".join(row)
        marks = ", ".join("?" * len(row))
        with db.write() as conn:
            conn.execute(f"INSERT INTO {table} ({columns}) VALUES ({marks})", tuple(row.values()))

    return insert


@pytest.fixture
def make_world(seed):
    def make(offset_s: int = 0) -> str:
        world_id = new_id()
        expires = clock.iso(clock.now() + timedelta(hours=48))
        seed("world", id=world_id, offset_s=offset_s, expires_at=expires)
        return world_id

    return make


@pytest.fixture
def tick(new_client):
    return lambda world_id=None: asyncio.run(scheduler.tick(world_id))


@pytest.fixture
def live_server(tmp_path, fake_clock):
    """The app on a real port in a thread. Yields its address."""
    with socket.socket() as probe:
        probe.bind(("127.0.0.1", 0))
        port = probe.getsockname()[1]
    origin = f"http://localhost:{port}"
    app = create_app(settings_for(tmp_path / "live", origin), run_scheduler=False)
    server = uvicorn.Server(
        uvicorn.Config(
            app, host="127.0.0.1", port=port, access_log=False, timeout_graceful_shutdown=5
        )
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    deadline = time.monotonic() + 20
    while not server.started:
        assert thread.is_alive() and time.monotonic() < deadline, "server did not start"
        time.sleep(0.02)
    yield origin
    stream.close_all()
    server.should_exit = True
    thread.join(timeout=20)
    assert not thread.is_alive(), "server did not stop"

"""Start-up, headers, the single-process lock and the things later tasks rely on."""

import json
import os
import subprocess
import sys

import httpx
import pytest
from conftest import settings_for
from fastapi.testclient import TestClient
from koodu import clock, config, db, features, stream
from koodu.app import create_app
from koodu.lock import AlreadyRunning


@pytest.mark.covers("R26")
def test_health_says_what_is_fake(new_client):
    assert new_client().get("/api/health").json() == {
        "ok": True,
        "ai": "fake",
        "voice": "fake",
        "calls": "fake",
    }


@pytest.mark.covers("R26")
@pytest.mark.parametrize(
    "env",
    [
        {"SARVAM_MODE": "live"},
        {"VOICE_MODE": "web"},
        {"VOICE_MODE": "phone"},
        {"CALL_MODE": "livekit"},
        {"CALL_MODE": "other"},
        {"KOODU_ORIGIN": "https://koodu.example", "KOODU_TEST": "1"},
        {"KOODU_ORIGIN": "https://koodu.example", "KOODU_TEST": "0"},  # no KOODU_SECRET
    ],
)
def test_start_up_refuses_bad_settings(tmp_path, env):
    with pytest.raises(config.ConfigError):
        config.load({"KOODU_DATA": str(tmp_path), **env})


@pytest.mark.covers("R26")
def test_a_set_variable_beats_dot_env_even_when_empty(tmp_path, monkeypatch):
    env_file = tmp_path / ".env"
    env_file.write_text("SARVAM_API_KEY=from-file\nKOODU_EXTRA='quoted'\n", encoding="utf-8")
    monkeypatch.setenv("SARVAM_API_KEY", "")
    monkeypatch.delenv("KOODU_EXTRA", raising=False)
    env = config.read_env(env_file)
    assert env["SARVAM_API_KEY"] == "" and env["KOODU_EXTRA"] == "quoted"


def test_the_origin_must_match_except_for_the_webhook(make_user, new_client):
    amma = make_user("Amma")
    body = {"name": "Family", "type": "family"}
    for headers in ({"Origin": "https://evil.example"}, {"Origin": ""}):
        response = amma.client.post("/api/groups", json=body, headers=headers)
        assert response.status_code == 403
        assert response.json()["error"]["code"] == "forbidden"
    webhook = amma.client.post("/api/hooks/elder/x/y", headers={"Origin": ""})
    assert webhook.status_code in (404, 405, 400)


def test_security_headers_and_error_shape(new_client):
    client = new_client()
    response = client.get("/api/me")
    assert response.status_code == 401
    assert response.json() == {"error": {"code": "signed_out", "message_key": "errors.signed_out"}}
    headers = response.headers
    assert headers["x-content-type-options"] == "nosniff"
    assert headers["referrer-policy"] == "no-referrer"
    assert "frame-ancestors 'none'" in headers["content-security-policy"]
    assert "camera=(self)" in headers["permissions-policy"]
    assert headers["cache-control"] == "no-store"
    assert client.get("/api/nothing").json()["error"]["code"] == "not_found"
    huge = client.post("/api/auth/signin", content=b"x" * (13 * 1024 * 1024))
    assert huge.status_code == 413


def test_the_web_app_manifest_icons_and_service_worker_are_served(new_client):
    client = new_client()
    manifest = client.get("/manifest.webmanifest").json()
    assert manifest["display"] == "standalone" and manifest["start_url"] == "/"
    for icon in manifest["icons"]:
        image = client.get(icon["src"])
        assert image.status_code == 200 and image.headers["content-type"] == "image/png"
    worker = client.get("/sw.js")
    assert worker.status_code == 200 and "javascript" in worker.headers["content-type"]
    page = client.get("/g/abc")
    assert page.status_code == 200 and '<div id="root">' in page.text
    assert client.get("/assets/missing.js").status_code == 404
    assert '<div id="root">' in client.get("/..%2F..%2Fpyproject.toml").text


def test_test_routes_exist_only_in_test_mode(tmp_path, fake_clock):
    settings = settings_for(tmp_path, KOODU_TEST="0")
    app = create_app(settings, run_scheduler=False)
    headers = {"Origin": settings.origin}
    with TestClient(app, base_url=settings.origin, headers=headers) as client:
        response = client.post("/api/test/clock", json={"now": "2027-01-01T00:00:00Z"})
        assert response.status_code in (404, 405)
        assert clock.now() == fake_clock.now()


def test_test_clock_sets_time_and_ticks(new_client, settings):
    client = new_client()
    response = client.post("/api/test/clock", json={"now": "2027-01-01T10:00:00+05:30"})
    assert response.status_code == 204
    assert clock.iso(clock.now()).startswith("2027-01-01T04:30:0")
    with db.read() as conn:  # the tick planned the nightly clean-up
        assert conn.execute("SELECT count(*) FROM job WHERE kind = 'clean_core'").fetchone()[0] == 1


def test_a_second_server_on_the_same_data_refuses_to_start(new_client, settings):
    second = create_app(settings, run_scheduler=False)
    with pytest.raises(AlreadyRunning):
        with TestClient(second):
            pass
    env = os.environ | {
        "KOODU_DATA": str(settings.data),
        "KOODU_PORT": "0",
        "KOODU_TEST": "1",
        "KOODU_ORIGIN": settings.origin,
    }
    result = subprocess.run(
        [sys.executable, "-m", "koodu.serve"], env=env, capture_output=True, text=True, timeout=60
    )
    assert result.returncode != 0
    assert "Another Koodu server" in result.stderr + result.stdout


def test_a_feature_is_found_without_editing_a_shared_file(tmp_path, monkeypatch):
    package = tmp_path / "zz_sample"
    package.mkdir()
    (package / "__init__.py").write_text(
        "from fastapi import APIRouter\n"
        "router = APIRouter()\n"
        "@router.get('/zz-sample')\n"
        "def sample():\n"
        "    return {'found': True}\n",
        encoding="utf-8",
    )
    monkeypatch.setattr(features, "__path__", [*features.__path__, str(tmp_path)])
    settings = settings_for(tmp_path / "data")
    app = create_app(settings, run_scheduler=False)
    try:
        with TestClient(app) as client:
            assert client.get("/api/zz-sample").json() == {"found": True}
    finally:
        sys.modules.pop("koodu.features.zz_sample", None)


@pytest.mark.covers("R4")
def test_the_stream_tells_members_that_someone_joined(live_server):
    headers = {"Origin": live_server}

    def browser(handle):
        client = httpx.Client(base_url=live_server, headers=headers, timeout=10)
        body = {"handle": handle, "pin": "482913", "adult": True}
        assert client.post("/api/auth/signup", json=body).status_code == 200
        return client

    amma, appa = browser("amma"), browser("appa")
    group = amma.post("/api/groups", json={"name": "Family", "type": "family"}).json()
    url = amma.post(f"/api/groups/{group['id']}/invites").json()["url"]
    assert httpx.get(f"{live_server}/api/stream").status_code == 401
    with amma.stream("GET", "/api/stream") as events:
        assert events.headers["content-type"].startswith("text/event-stream")
        lines = events.iter_lines()
        assert next(lines) == ": connected"
        appa.post(f"/api/invites/{url.rsplit('/', 1)[1]}/accept")
        data = next(line for line in lines if line.startswith("data: "))
        assert json.loads(data[6:]) == {"type": "plant", "group_id": group["id"]}
        stream.close_all()  # what a stop signal does
        assert [line for line in lines if line] == []
    assert amma.get(f"/api/groups/{group['id']}").json()["count"] == 2


@pytest.mark.covers("R28")
def test_twenty_people_writing_at_once_get_no_errors(live_server):
    import threading

    statuses: list[int] = []

    def person(n: int) -> None:
        with httpx.Client(base_url=live_server, headers={"Origin": live_server}, timeout=60) as c:
            body = {"handle": f"writer{n}", "pin": "482913", "adult": True}
            statuses.append(c.post("/api/auth/signup", json=body).status_code)
            group = c.post("/api/groups", json={"name": "G", "type": "friends"})
            statuses.append(group.status_code)
            statuses.append(c.post(f"/api/groups/{group.json()['id']}/invites").status_code)
            statuses.append(c.patch("/api/me", json={"name": f"Writer {n}"}).status_code)

    threads = [threading.Thread(target=person, args=(n,)) for n in range(20)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=120)
    assert statuses == [200] * 80


def test_logs_carry_no_invite_token(make_user, make_group, new_client, caplog):
    caplog.set_level("INFO")
    amma = make_user("Amma")
    group = make_group(amma)
    token = amma.client.post(f"/api/groups/{group['id']}/invites").json()["url"].rsplit("/", 1)[1]
    new_client().get(f"/api/invites/{token}")
    new_client().get(f"/join/{token}")
    ours = [r.getMessage() for r in caplog.records if r.name.startswith("koodu")]
    assert ours and not any(token in line for line in ours)


def test_lock_is_free_again_after_shutdown(tmp_path, fake_clock):
    settings = settings_for(tmp_path)
    for _ in range(2):
        with TestClient(create_app(settings, run_scheduler=False)):
            pass

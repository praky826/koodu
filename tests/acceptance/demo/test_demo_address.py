"""Behind Caddy the sandbox limit counts each visitor, not the proxy (deploy/compose.yaml sets
FORWARDED_ALLOW_IPS=*). Uvicorn's own config is loaded, as koodu.serve leaves it."""

import pytest
import uvicorn
from fastapi.testclient import TestClient
from helpers import rows

PROXY = ("172.18.0.3", 40000)  # a container that is not this machine
ORIGIN = {"Origin": "http://localhost:8000"}  # the app's own address in these tests


def counted(app, monkeypatch, allow: str | None, visitors: list[str]) -> list[str]:
    """Start a sandbox for each visitor through the proxy; who the limit was counted for."""
    if allow is None:
        monkeypatch.delenv("FORWARDED_ALLOW_IPS", raising=False)
    else:
        monkeypatch.setenv("FORWARDED_ALLOW_IPS", allow)
    config = uvicorn.Config(app, lifespan="off")
    config.load()
    for visitor in visitors:
        client = TestClient(config.loaded_app, client=PROXY, base_url="http://localhost:8000")
        headers = ORIGIN | {"X-Forwarded-For": visitor}
        assert client.post("/api/demo/start", json={"lang": "en"}, headers=headers).is_success
    return sorted(row["who"] for row in rows("SELECT who FROM rate WHERE name = 'sandbox'"))


@pytest.mark.covers("R30")
def test_behind_the_proxy_each_address_is_counted_by_itself(app, new_client, monkeypatch):
    assert counted(app, monkeypatch, "*", ["203.0.113.7", "198.51.100.9"]) == [
        "198.51.100.9",
        "203.0.113.7",
    ]


@pytest.mark.covers("R30")
def test_without_the_setting_the_header_is_ignored(app, new_client, monkeypatch):
    assert counted(app, monkeypatch, None, ["203.0.113.7", "198.51.100.9"]) == [PROXY[0]]

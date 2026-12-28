"""What a host such as Railway needs."""

from koodu import config, limits


def test_the_address_railway_gives_is_the_origin(tmp_path):
    env = {"KOODU_DATA": str(tmp_path), "KOODU_SECRET": "x" * 40}
    given = env | {"RAILWAY_PUBLIC_DOMAIN": "koodu.up.railway.app"}
    assert config.load(given).origin == "https://koodu.up.railway.app"
    own = given | {"KOODU_ORIGIN": "https://koodu.example.org"}
    assert config.load(own).origin == "https://koodu.example.org"
    assert config.load(env).origin == "http://localhost:8000"


def test_each_visitor_has_their_own_demo_limit(new_client, monkeypatch):
    first, second = new_client(), new_client()

    def demo(client, address):
        return client.post("/api/demo/start", headers={"X-Real-IP": address}).status_code

    monkeypatch.setitem(limits.LIMITS, "sandbox", (1, limits.HOUR))
    assert demo(first, "203.0.113.1") == 200
    assert demo(second, "203.0.113.2") == 429  # not on Railway: the header is not believed
    monkeypatch.setenv("RAILWAY_PUBLIC_DOMAIN", "koodu.up.railway.app")
    assert demo(second, "203.0.113.2") == 200
    assert demo(second, "203.0.113.2") == 429


def test_no_two_files_differ_only_in_capitals():
    """On Windows and Mac `./Ring` finds ring.ts when Ring.tsx is meant, and nothing builds."""
    seen = {}
    for path in sorted((config.ROOT / "web" / "src").rglob("*.ts*")):
        name = path.relative_to(config.ROOT).with_suffix("").as_posix()
        assert seen.setdefault(name.lower(), name) == name, f"rename {path.name}"

"""Tools the acceptance tests share. Nothing here knows how a feature is built inside:
it uses the HTTP API, the tables of CONTRACTS 3 and the shared functions of CONTRACTS 4.

There must be no second conftest.py below this folder: test files import from this one
by name, and two files with that name would hide each other.
"""

from __future__ import annotations

import asyncio
import base64
import contextlib
import io
import json
import re
import threading
import time
import uuid
import wave
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from zoneinfo import ZoneInfo

import http_ece
import httpx
import respx
from conftest import settings_for
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from koodu import ai, clock, config, db, i18n, stream
from PIL import Image

IST = ZoneInfo("Asia/Kolkata")
KEY = "fake-sarvam-key"


# --- time -------------------------------------------------------------------------------


def local(text: str, tz: str = "Asia/Kolkata") -> datetime:
    """local("2026-12-26 20:00") is that wall-clock time in India."""
    return datetime.fromisoformat(text).replace(tzinfo=ZoneInfo(tz))


# --- database ---------------------------------------------------------------------------


def rows(sql: str, *args) -> list[dict]:
    with db.read() as conn:
        return [dict(row) for row in conn.execute(sql, args)]


def run(sql: str, *args) -> None:
    with db.write() as conn:
        conn.execute(sql, args)


def world_of(user_id: str) -> str:
    return rows("SELECT world_id FROM app_user WHERE id = ?", user_id)[0]["world_id"]


def everything() -> dict[str, list[dict]]:
    """Every row of every table."""
    names = [r["name"] for r in rows("SELECT name FROM sqlite_master WHERE type = 'table'")]
    return {n: rows(f'SELECT * FROM "{n}"') for n in names if not n.startswith("sqlite_")}


def mentions(*needles: str, skip: tuple[str, ...] = ()) -> list[str]:
    """Rows, as "table: row", that contain any of these texts."""
    return [
        f"{table}: {row}"
        for table, found in everything().items()
        if table not in skip
        for row in found
        if any(n in json.dumps(row, ensure_ascii=False, default=str) for n in needles)
    ]


def pushes(*kinds: str) -> list[dict]:
    """Stored pushes of these kinds. Name the kinds: other features add their own."""
    marks = ", ".join("?" * len(kinds))
    return rows(f"SELECT * FROM push_item WHERE kind IN ({marks})", *kinds)


def stored_files(settings: config.Settings) -> set[str]:
    """Files in KOODU_DATA other than the database, the lock and the generated keys."""
    own = re.compile(r"^(koodu\.db.*|server\.lock|secret|vapid)$")
    return {
        path.relative_to(settings.data).as_posix()
        for path in settings.data.rglob("*")
        if path.is_file() and not own.match(path.name)
    }


# --- photos (POST /photos) --------------------------------------------------------------


def picture(size=(1600, 1200), colour=(200, 120, 60)) -> bytes:
    """A JPEG with camera metadata in it, as a phone would send."""
    image = Image.new("RGB", size, colour)
    exif = Image.Exif()
    exif[0x010F] = "SecretCameraMaker"
    out = io.BytesIO()
    image.save(out, "JPEG", exif=exif)
    return out.getvalue()


def send_photo(
    user, kind="instant", group=None, caption=None, no_reuse=False, client_id=None, file=None
) -> httpx.Response:
    data = {
        "client_id": client_id or str(uuid.uuid4()),
        "kind": kind,
        "no_reuse": "true" if no_reuse else "false",
    }
    if group:
        data["group_id"] = group["id"]
    if caption is not None:
        data["caption"] = caption
    return user.client.post(
        "/api/photos",
        data=data,
        files={"file": ("shot.jpg", file or picture(), "image/jpeg")},
    )


def sent_photo(user, *args, **kwargs) -> str:
    response = send_photo(user, *args, **kwargs)
    assert response.status_code == 200, f"POST /photos -> {response.status_code}"
    return response.json()["id"]


def let_go(fake_clock, tick, world_id=None) -> None:
    """Undo's 5 seconds pass and the scheduler runs, as scheduler.wake would make it."""
    fake_clock.advance(6)
    tick(world_id)


def react(user, photo_id: str, laugh=False, heart=False) -> None:
    opened = user.client.post(f"/api/photos/{photo_id}/open")
    assert opened.status_code == 200, f"open -> {opened.status_code}"
    done = user.client.put(
        f"/api/photos/{photo_id}/reactions", json={"laugh": laugh, "heart": heart}
    )
    assert done.status_code == 204, f"reactions -> {done.status_code}"


# --- the live stream --------------------------------------------------------------------


class Listener:
    """What GET /stream would send one person."""

    def __init__(self, user):
        self.user_id = user.id
        self.events: list[dict] = []
        self._ready = threading.Event()
        self._thread = threading.Thread(target=lambda: asyncio.run(self._main()), daemon=True)

    async def _main(self) -> None:
        self._loop, self._task = asyncio.get_running_loop(), asyncio.current_task()
        source = stream.events(self.user_id)
        try:
            async for chunk in source:
                if chunk.startswith(": connected"):
                    self._ready.set()
                elif chunk.startswith("data: "):
                    self.events.append(json.loads(chunk[6:]))
        except asyncio.CancelledError:
            pass
        finally:
            await source.aclose()

    def types(self) -> set[str]:
        time.sleep(0.4)  # hints cross threads; give late ones a chance to show up
        return {event["type"] for event in self.events}


@contextlib.contextmanager
def listening(user):
    listener = Listener(user)
    listener._thread.start()
    assert listener._ready.wait(5)
    try:
        yield listener
    finally:
        listener._loop.call_soon_threadsafe(listener._task.cancel)
        listener._thread.join(5)


# --- settings for real modes, without real services -------------------------------------


def use_env(monkeypatch, **env) -> dict:
    """Settings does not carry the service keys, so features read them from the
    environment (config.read_env). Tests therefore set both."""
    for name, value in env.items():
        monkeypatch.setenv(name, value)
    return env


def live_settings(monkeypatch, data, **extra) -> config.Settings:
    """SARVAM_MODE=live with a made-up key. Until T5 has built it the app would refuse to
    start, so this gives fake mode and the test fails on needs_live() instead."""
    env = use_env(monkeypatch, SARVAM_MODE="live", SARVAM_API_KEY=KEY, **extra)
    settings = settings_for(data, **env)
    try:
        ai.check_ready(settings)
    except config.ConfigError:
        return settings_for(data)
    return settings


def needs_live(client) -> None:
    assert client.get("/api/health").json()["ai"] == "live", "live mode is not built (T5)"


# --- the grandparent --------------------------------------------------------------------


def add_elder(user, group, **changes):
    body = {"name": "Ajji", "phone": "+91 55500 00001", "lang": "en", "asked": True} | changes
    return user.client.post(f"/api/groups/{group['id']}/elder", json=body)


def agent_env(monkeypatch, mode) -> dict:
    return use_env(
        monkeypatch,
        VOICE_MODE=mode,
        SARVAM_AGENT_KEY="made-up-agent",
        SARVAM_AGENT_ORG="org",
        SARVAM_AGENT_WORKSPACE="space",
        SARVAM_AGENT_APP="app",
        SARVAM_AGENT_APP_VERSION="1",
        SARVAM_AGENT_CONNECTION="line",
        SARVAM_AGENT_NUMBER="+915550000099",
        ELDER_DIAL_ALLOWLIST="+915550000001",
    )


# --- Sarvam, pretended ------------------------------------------------------------------


def wav(seconds: float = 0.1, rate: int = 8000) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as sound:
        sound.setnchannels(1)
        sound.setsampwidth(2)
        sound.setframerate(rate)
        sound.writeframes(b"\0\0" * int(seconds * rate))
    return out.getvalue()


def _fill(schema: dict, text: str, count: int, root: dict | None = None):
    """A value that fits this JSON schema, with `text` in every string."""
    root = root or schema
    if "$ref" in schema:
        node = root
        for part in schema["$ref"].removeprefix("#/").split("/"):
            node = node[part]
        return _fill(node, text, count, root)
    if "enum" in schema:
        return schema["enum"][0]
    for union in ("anyOf", "oneOf"):
        if union in schema:
            return _fill(schema[union][0], text, count, root)
    kind = schema.get("type")
    kind = kind[0] if isinstance(kind, list) else kind
    if kind == "object" or "properties" in schema:
        return {k: _fill(v, text, count, root) for k, v in schema.get("properties", {}).items()}
    if kind == "array":
        return [_fill(schema.get("items", {"type": "string"}), text, count, root)] * count
    return {"boolean": True, "integer": 1, "number": 1}.get(kind, text)


class Sarvam:
    """Answers like api.sarvam.ai and apps.sarvam.ai (shapes from docs.sarvam.ai, read
    26 Dec 2026). Nothing leaves the machine.

    Chat answers fit the JSON schema the request asks for in `response_format`; without
    one the answer is `text` as it is.
    """

    def __init__(self):
        self.requests: list[httpx.Request] = []
        self.fail = None  # a status, "timeout" or "bad_json"
        self.text = "A kind line"
        self.count = 1  # how many entries a list in a chat answer has
        self.yes = 0.98  # the probability Prism gives to "yes"
        self.tokens = (1000, 200)
        self.attempts: list[dict] = []  # List attempts
        self.dialled: list[dict] = []  # bodies of outbound calls
        self.dial_result = None  # a status, "timeout", or a function called while dialling

    # what was asked
    def at(self, path: str) -> list[dict]:
        found = [r for r in self.requests if r.url.path == path]
        return [json.loads(r.content) for r in found]

    def raw_at(self, path: str) -> bytes:
        return b"".join(r.content for r in self.requests if r.url.path == path)

    @property
    def raw(self) -> str:
        return "\n".join(r.content.decode("utf-8", "replace") for r in self.requests)

    # answers
    def _failure(self, fail, request) -> httpx.Response:
        if fail == "timeout":
            raise httpx.ReadTimeout("slow", request=request)
        if fail == "bad_json":
            return httpx.Response(200, text="<html>not json</html>")
        code = {402: "insufficient_quota_error", 403: "invalid_api_key_error"}.get(fail, "error")
        error = {"message": "no", "code": code, "request_id": "r1"}
        return httpx.Response(fail, json={"error": error})

    def handle(self, request: httpx.Request) -> httpx.Response:
        self.requests.append(request)
        path = request.url.path
        if request.url.host == "apps.sarvam.ai":
            return self._agent(request, path)
        if self.fail:
            return self._failure(self.fail, request)
        if path == "/speech-to-text":
            body = {"request_id": "r1", "transcript": self.text, "language_code": "kn-IN"}
            return httpx.Response(200, json=body)
        if path == "/text-to-speech":
            audio = base64.b64encode(wav()).decode()
            return httpx.Response(200, json={"request_id": "r1", "audios": [audio]})
        body = json.loads(request.content or b"{}")
        if path == "/translate":
            return httpx.Response(
                200,
                json={
                    "request_id": "r1",
                    "translated_text": f"<{body['target_language_code']}> {body['input']}",
                    "source_language_code": body["source_language_code"],
                },
            )
        if path == "/v2/chat/completions":
            return httpx.Response(200, json=self._chat(body))
        if path == "/v2/embeddings":
            data = [
                {"object": "embedding", "index": n, "embedding": [1.0] + [0.0] * 767}
                for n, _ in enumerate(body["input"])
            ]
            usage = {"prompt_tokens": 10, "total_tokens": 10}
            return httpx.Response(200, json={"model": body["model"], "data": data, "usage": usage})
        if path == "/v2/systemone":
            return httpx.Response(200, json=self._decide(body))
        return httpx.Response(404, json={"error": {"message": f"no {path}"}})

    def _chat(self, body: dict) -> dict:
        wanted = body.get("response_format") or {}
        content = self.text
        if wanted.get("type") == "json_schema":
            schema = wanted["json_schema"].get("schema", {})
            content = json.dumps(_fill(schema, self.text, self.count), ensure_ascii=False)
        asked, answered = self.tokens
        return {
            "id": "c1",
            "object": "chat.completion",
            "created": 1,
            "model": body["model"],
            "choices": [
                {
                    "index": 0,
                    "finish_reason": "stop",
                    "message": {"role": "assistant", "content": content},
                }
            ],
            "usage": {
                "prompt_tokens": asked,
                "completion_tokens": answered,
                "total_tokens": asked + answered,
            },
        }

    def _decide(self, body: dict) -> dict:
        answers = {}
        for name, question in body["questions"].items():
            if question["type"] == "noul":
                answers[name] = {"type": "noul", "noul": self.yes}
                continue
            keys = list(question["criteria"])
            if question["type"] == "score":
                keys = [str(n) for n in range(len(keys))]
            pick = keys[0] if self.yes > 0.5 else keys[-1]
            odds = {k: float(k == pick) for k in keys}
            answer = {"type": question["type"], "confidence": 1.0, "probabilities": odds}
            if question["type"] == "score":
                answer |= {"score": float(pick), "legend": dict.fromkeys(keys, "")}
            else:
                answer |= {"choice": pick}
            answers[name] = answer
        usage = {"input_tokens": self.tokens[0], "output_tokens": 0}
        return {"model": body["model"], "answers": answers, "usage": usage}

    def _agent(self, request: httpx.Request, path: str) -> httpx.Response:
        if request.method == "POST" and path.endswith("/outbounds"):
            self.dialled.append(json.loads(request.content))
            if callable(self.dial_result):
                self.dial_result(self.dialled[-1])
            elif self.dial_result:
                return self._failure(self.dial_result, request)
            return httpx.Response(200, json={"attempt_id": f"attempt-{len(self.dialled)}"})
        if request.method == "GET" and path.endswith("/attempts"):
            page = {"items": self.attempts, "total": len(self.attempts), "limit": 20, "offset": 0}
            return httpx.Response(200, json=page | {"next_page_uri": "", "prev_page_uri": ""})
        return httpx.Response(404, json={"detail": f"no {path}"})


@contextlib.contextmanager
def pretend_sarvam():
    """Every outgoing httpx request is answered by the Sarvam above, or refused."""
    fake = Sarvam()
    with respx.mock(assert_all_called=False, assert_all_mocked=True) as router:
        router.route(host__regex=r"^(api|apps)\.sarvam\.ai$").mock(side_effect=fake.handle)
        yield fake


# --- a push service, pretended ----------------------------------------------------------


def _b64(raw: bytes) -> str:
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


class Phone:
    """One browser's push subscription. `messages` are decrypted texts, newest last."""

    def __init__(self, server: PushService, name: str):
        self.path = f"/push/{name}"
        self.endpoint = server.address + self.path
        self._key = ec.generate_private_key(ec.SECP256R1())
        self._auth = uuid.uuid4().bytes
        self.requests: list[tuple[dict, bytes]] = []
        self.status = 201

    @property
    def subscription(self) -> dict:
        """What PushSubscription.toJSON() gives in a browser."""
        point = self._key.public_key().public_bytes(
            serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
        )
        keys = {"p256dh": _b64(point), "auth": _b64(self._auth)}
        return {"endpoint": self.endpoint, "expirationTime": None, "keys": keys}

    @property
    def messages(self) -> list[str]:
        out = []
        for headers, body in self.requests:
            assert headers["content-encoding"] == "aes128gcm"
            plain = http_ece.decrypt(
                body, private_key=self._key, auth_secret=self._auth, version="aes128gcm"
            ).decode()
            with contextlib.suppress(ValueError):
                plain = json.dumps(json.loads(plain), ensure_ascii=False)
            out.append(plain)
        return out

    @property
    def ttls(self) -> list[int]:
        return [int(headers["ttl"]) for headers, _ in self.requests]

    def wait(self, count: int, seconds: float = 5) -> None:
        """For what is sent at once, outside a tick."""
        deadline = time.monotonic() + seconds
        while len(self.requests) < count and time.monotonic() < deadline:
            time.sleep(0.05)


class PushService:
    """A push service on 127.0.0.1. The app may post to it because KOODU_TEST=1."""

    def __init__(self):
        self.phones: dict[str, Phone] = {}
        phones = self.phones

        class Handler(BaseHTTPRequestHandler):
            def do_POST(self):
                body = self.rfile.read(int(self.headers.get("content-length", 0)))
                phone = phones[self.path]
                phone.requests.append(({k.lower(): v for k, v in self.headers.items()}, body))
                self.send_response(phone.status)
                self.send_header("content-length", "0")
                self.end_headers()

            def log_message(self, *args):
                pass

        self._server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.address = f"http://127.0.0.1:{self._server.server_port}"

    def subscribe(self, user) -> Phone:
        phone = Phone(self, uuid.uuid4().hex)
        self.phones[phone.path] = phone
        response = user.client.post("/api/push/subscription", json=phone.subscription)
        assert response.status_code < 300, f"POST /push/subscription -> {response.status_code}"
        return phone


@contextlib.contextmanager
def push_service():
    service = PushService()
    threading.Thread(target=service._server.serve_forever, daemon=True).start()
    try:
        yield service
    finally:
        service._server.shutdown()
        service._server.server_close()


def variants(kind: str, lang: str = "en", vars: dict | None = None) -> dict[str, str]:
    """{variant id: title} of content/notifications.en.json, in that language."""
    ids = [
        key.removeprefix("notif.").removesuffix(".title")
        for key in i18n.english()
        if key.startswith(f"notif.{kind}.") and key.endswith(".title")
    ]
    return {id: i18n.text(lang, f"notif.{id}.title", vars or {}) for id in ids}


def which(message: str, kind: str, lang: str = "en", vars: dict | None = None) -> str | None:
    """The id of the variant whose title is in this message."""
    found = [id for id, title in variants(kind, lang, vars).items() if title in message]
    return max(found, key=len) if found else None


# --- odds and ends ----------------------------------------------------------------------


def iso_in(seconds: float) -> str:
    return clock.iso(clock.now() + timedelta(seconds=seconds))


def without_time(body: dict) -> dict:
    """A /sync answer without its clock."""
    return {k: v for k, v in body.items() if k != "world"}

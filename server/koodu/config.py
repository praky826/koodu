"""Settings from the environment and .env (CONTRACTS 9).

A variable that is already set wins over .env, even when it is empty. Asking for a
real mode without its values stops start-up. A fake is never used silently.
"""

from __future__ import annotations

import base64
import os
import secrets
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

ROOT = Path(__file__).resolve().parents[2]

LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}
AGENT_KEYS = [
    "SARVAM_AGENT_KEY",
    "SARVAM_AGENT_ORG",
    "SARVAM_AGENT_WORKSPACE",
    "SARVAM_AGENT_APP",
    "SARVAM_AGENT_APP_VERSION",
]
PHONE_KEYS = ["SARVAM_AGENT_CONNECTION", "SARVAM_AGENT_NUMBER"]
LIVEKIT_KEYS = ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"]


class ConfigError(RuntimeError):
    pass


@dataclass(frozen=True)
class Settings:
    origin: str
    host: str
    port: int
    data: Path
    test: bool
    secret: str
    sarvam_mode: str
    sarvam_stop: bool
    voice_mode: str
    call_mode: str
    elder_dial_allowlist: tuple[str, ...]
    elder_dial_public: bool
    vapid_private_key: str
    vapid_subject: str

    @property
    def hosted(self) -> bool:
        parts = urlsplit(self.origin)
        return parts.scheme == "https" and parts.hostname not in LOCAL_HOSTS


def read_env(env_file: Path | None = None) -> dict[str, str]:
    """The process environment, filled in from .env for names that are not set."""
    values: dict[str, str] = {}
    path = env_file or ROOT / ".env"
    if path.is_file():
        for line in path.read_text(encoding="utf-8-sig").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            name, value = line.split("=", 1)
            name = name.removeprefix("export ").strip()
            value = value.strip()
            if len(value) >= 2 and value[0] == value[-1] and value[0] in "\"'":
                value = value[1:-1]
            values[name] = value
    values.update(os.environ)
    return values


def _stored(path: Path, make) -> str:
    """Read a value from the data directory, creating it on first run."""
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        try:
            fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
        except FileExistsError:
            pass
        else:
            with os.fdopen(fd, "w", encoding="ascii") as f:
                f.write(make())
    return path.read_text(encoding="ascii").strip()


def _new_vapid_key() -> str:
    key = ec.generate_private_key(ec.SECP256R1())
    raw = key.private_numbers().private_value.to_bytes(32, "big")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()


def vapid_public_key(private_key: str) -> str:
    raw = base64.urlsafe_b64decode(private_key + "=" * (-len(private_key) % 4))
    public = ec.derive_private_key(int.from_bytes(raw, "big"), ec.SECP256R1()).public_key()
    point = public.public_bytes(
        serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint
    )
    return base64.urlsafe_b64encode(point).rstrip(b"=").decode()


def load(env: dict[str, str] | None = None) -> Settings:
    env = read_env() if env is None else env

    def get(name: str, default: str = "") -> str:
        return env.get(name, "").strip() or default

    def one_of(name: str, allowed: tuple[str, ...]) -> str:
        value = get(name, allowed[0])
        if value not in allowed:
            raise ConfigError(f"{name} must be one of {', '.join(allowed)}")
        return value

    def need(names: list[str], because: str) -> None:
        missing = [n for n in names if not get(n)]
        if missing:
            raise ConfigError(
                f"{because} needs these values, which are empty: {', '.join(missing)}"
            )

    try:
        port = int(get("KOODU_PORT", "8000"))
    except ValueError:
        raise ConfigError("KOODU_PORT must be a number") from None
    given = get("RAILWAY_PUBLIC_DOMAIN")  # Railway sets it once the service has an address
    here = f"https://{given}" if given else f"http://localhost:{port}"
    origin = get("KOODU_ORIGIN", here).rstrip("/")
    data = Path(get("KOODU_DATA", "./data"))
    if not data.is_absolute():
        data = ROOT / data
    test = get("KOODU_TEST", "0") == "1"
    local = urlsplit(origin).hostname in LOCAL_HOSTS
    if test and not local:
        raise ConfigError("KOODU_TEST=1 is refused unless KOODU_ORIGIN is localhost")

    sarvam_mode = one_of("SARVAM_MODE", ("fake", "live"))
    voice_mode = one_of("VOICE_MODE", ("fake", "models", "web", "phone"))
    call_mode = one_of("CALL_MODE", ("fake", "livekit"))
    if sarvam_mode == "live":
        need(["SARVAM_API_KEY"], "SARVAM_MODE=live")
    if voice_mode in ("web", "phone"):
        need(AGENT_KEYS + (PHONE_KEYS if voice_mode == "phone" else []), f"VOICE_MODE={voice_mode}")
    if call_mode == "livekit":
        need(LIVEKIT_KEYS, "CALL_MODE=livekit")

    secret = get("KOODU_SECRET")
    hosted = urlsplit(origin).scheme == "https" and not local
    if not secret and hosted:
        raise ConfigError("KOODU_SECRET is required when hosted")
    data.mkdir(parents=True, exist_ok=True)
    if not secret:
        secret = _stored(data / "secret", lambda: secrets.token_urlsafe(32))
    vapid = get("VAPID_PRIVATE_KEY") or _stored(data / "vapid", _new_vapid_key)

    return Settings(
        origin=origin,
        host=get("KOODU_HOST", "127.0.0.1"),
        port=port,
        data=data,
        test=test,
        secret=secret,
        sarvam_mode=sarvam_mode,
        sarvam_stop=get("SARVAM_STOP", "0") == "1",
        voice_mode=voice_mode,
        call_mode=call_mode,
        elder_dial_allowlist=tuple(
            n.strip() for n in get("ELDER_DIAL_ALLOWLIST").split(",") if n.strip()
        ),
        elder_dial_public=get("ELDER_DIAL_PUBLIC", "0") == "1",
        vapid_private_key=vapid,
        vapid_subject=get("VAPID_SUBJECT", "mailto:admin@example.com"),
    )


_current: Settings | None = None


def use(settings: Settings) -> Settings:
    global _current
    _current = settings
    return settings


def settings() -> Settings:
    return _current or use(load())

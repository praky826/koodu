"""The AI gateway (CONTRACTS 5). Only this package talks to Sarvam, except Voice Agents.

The foundation ships the fakes; T5 adds the real calls. Every call is async, returns
AiResult(value, source) and never raises for a provider error. A result whose source
is "fake" must be labelled on screen.
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from koodu import i18n
from koodu.ai import spend
from koodu.config import ConfigError, Settings

__all__ = [
    "AiResult",
    "Ctx",
    "check_ready",
    "describe",
    "faithful",
    "news",
    "safe_to_read",
    "speak",
    "spend",
    "titles",
    "transcribe",
    "translate",
]


@dataclass(frozen=True)
class Ctx:
    feature: str
    user_id: str | None = None
    world_id: str | None = None


@dataclass(frozen=True)
class AiResult:
    value: Any
    source: str  # sarvam | cache | fake | fallback


def check_ready(settings: Settings) -> None:
    """A fake is never used silently: live mode stops start-up until T5 builds it."""
    if settings.sarvam_mode == "live":
        raise ConfigError("SARVAM_MODE=live is not built yet (task T5). Use SARVAM_MODE=fake.")


def _fake(value: Any) -> AiResult:
    return AiResult(value, "fake")


async def transcribe(audio: bytes, lang: str, ctx: Ctx) -> AiResult:
    return _fake("This is a sample answer.")


async def speak(text: str, lang: str, feature: str, ctx: Ctx) -> AiResult:
    """value is a path to the audio. The fake has none; the browser may speak instead."""
    return _fake(None)


async def translate(text: str, src: str, dst: str, feature: str, ctx: Ctx) -> AiResult:
    return _fake(f"[{dst}] {text}")


async def titles(items: list, lang: str, ctx: Ctx) -> AiResult:
    """One title per item, from content/wrapped.en.json."""
    fixed = [value for key, value in i18n.english().items() if key.startswith("wrapped_title.")]
    return _fake([fixed[n % len(fixed)] for n in range(len(items))])


async def news(facts: list[dict], lang: str, ctx: Ctx) -> AiResult:
    """facts: [{"key": <a key of content/elder.en.json>, ...its placeholders}]."""
    lines = [i18n.text(lang, f"elder.{fact['key']}", fact) for fact in facts]
    return _fake(" ".join(lines))


async def safe_to_read(text: str, ctx: Ctx) -> AiResult:
    return _fake("UNSAFE" not in text)


async def faithful(facts: list[dict], script: str, ctx: Ctx) -> AiResult:
    return _fake("INVENTED" not in script)


async def describe(jpeg: bytes, ctx: Ctx) -> AiResult:
    return _fake("a sample photo")

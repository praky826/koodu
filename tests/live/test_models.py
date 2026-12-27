"""One sample input to each real Sarvam model the app uses. Spends a few rupees.

    KOODU_SPEND_OK=yes ./check.sh live

Needs SARVAM_API_KEY in .env. A pass means the model answered in the shape the app
reads, not that the answer is good: read the printed output (add `-s`) for that. The
grandparent voice agent is set up in Sarvam's dashboard and is not tested here.
"""

from __future__ import annotations

import asyncio
import io
import wave

import pytest
from koodu import ai, config, db
from koodu.ai import make
from PIL import Image, ImageDraw

CTX = ai.Ctx("dev")
SENTENCE = "Today we made dosas at home and everyone laughed."


@pytest.fixture(scope="module", autouse=True)
def live():
    env = config.read_env()
    assert env.get("SARVAM_API_KEY"), "put SARVAM_API_KEY in .env"
    config.use(config.load(env | {"SARVAM_MODE": "live"}))
    db.init()


def run(call):
    result = asyncio.run(call)
    print(result)
    # "cache" is an earlier real answer; "fallback" means the call failed.
    assert result.source in ("sarvam", "cache"), result
    return result.value


def spoken(text: str = SENTENCE, lang: str = "en") -> bytes:
    """Speech made by Bulbul, so no recording of a person is needed."""
    name = run(ai.speak(text, lang, "dev", CTX))
    return (config.settings().data / name).read_bytes()


def times(audio: bytes, count: int) -> bytes:
    out = io.BytesIO()
    with wave.open(io.BytesIO(audio)) as one, wave.open(out, "wb") as many:
        many.setparams(one.getparams())
        many.writeframes(one.readframes(one.getnframes()) * count)
    return out.getvalue()


def seconds(audio: bytes) -> float:
    with wave.open(io.BytesIO(audio)) as sound:
        return sound.getnframes() / sound.getframerate()


@pytest.mark.parametrize("lang", sorted(ai.SPEAKERS))
def test_bulbul_has_each_voice(lang):
    assert spoken("Namaste.", lang)


def test_saaras():
    assert "dosa" in run(ai.transcribe(spoken(), "en", CTX)).lower()


def test_dictate_clip():
    audio = spoken()
    assert "dosa" in run(make.dictate(audio, "en", seconds(audio), CTX))["text"].lower()


def test_dictate_job():
    audio = spoken()
    long = times(audio, int(35 / seconds(audio)) + 1)
    assert make.DICTATE_CLIP_S + 1 < seconds(long) <= make.DICTATE_MAX_S
    assert "dosa" in run(make.dictate(long, "en", seconds(long), CTX))["text"].lower()


def test_105b_writes_a_memory_card_and_prism_checks_it():
    assert run(make.memory_card(SENTENCE, "hi", CTX))["title"]


def test_105b_writes_a_question():
    assert run(make.question(0, {"type": "family"}, [], CTX))


def test_105b_writes_the_news():
    assert run(ai.news([{"key": "tasks", "n": 2}, {"key": "call"}], "en", CTX))


def test_prism_answers():
    assert run(ai.safe_to_read("We had a lovely lunch together.", CTX)) is True


def test_gemma_describes_a_picture():
    image = Image.new("RGB", (256, 256), "white")
    ImageDraw.Draw(image).ellipse((48, 48, 208, 208), fill="red")
    out = io.BytesIO()
    image.save(out, "JPEG")
    assert run(ai.describe(out.getvalue(), CTX))


@pytest.mark.parametrize("dst", ["hi", "ur"])  # Mayura, then Sarvam Translate
def test_translation(dst):
    assert run(ai.translate(SENTENCE, "en", dst, "dev", CTX))

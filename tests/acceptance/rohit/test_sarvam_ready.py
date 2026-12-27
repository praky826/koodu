"""Checks before translating, long recordings, and what may be read aloud."""

import asyncio
import json
from datetime import timedelta

import httpx
import pytest
from conftest import START
from helpers import KEY, live_settings, pretend_sarvam, rows, wav
from koodu import ai, config, db
from koodu.ai import make


@pytest.fixture
def live(tmp_path, fake_clock, monkeypatch):
    fake_clock.set(START + timedelta(days=400))
    live_settings(monkeypatch, tmp_path)
    env = {"SARVAM_MODE": "live", "SARVAM_API_KEY": KEY}
    config.use(config.load({"KOODU_DATA": str(tmp_path), "KOODU_TEST": "1", **env}))
    db.init()
    with pretend_sarvam() as fake:
        yield fake


def test_set_b_news_is_checked_in_english_before_it_is_translated(live):
    live.text = "The family had a good week."
    result = asyncio.run(ai.news([{"key": "call"}], "as", ai.Ctx("text")))
    paths = [r.url.path for r in live.requests]
    assert paths.index("/v2/systemone") < paths.index("/translate"), paths
    checked = json.loads(live.requests[paths.index("/v2/systemone")].content)
    assert checked["state"]["script"] == live.text  # English, as written
    assert result.source == "sarvam"


def job_sdk(state="Completed", polls=2):
    """Just enough of sdk.dictate.jobs."""
    done = []

    class Result:
        transcript, text, usage = "um we made dosas", "We made dosas.", None

    class Jobs:
        async def create(self, **kwargs):
            return type("Made", (), {"job_id": "j1"})

        async def get(self, **kwargs):
            done.append("get")
            if len(done) == 1:
                raise httpx.ReadTimeout("slow")  # one bad read is not the end
            now = state if len(done) >= polls else "Running"
            return type("Job", (), {"job_state": now, "result": Result()})

        async def delete(self, **kwargs):
            done.append("delete")

    return type("Sdk", (), {"dictate": type("D", (), {"jobs": Jobs()})}), done


def test_a_long_recording_is_a_job_that_is_removed_afterwards(monkeypatch):
    monkeypatch.setattr(make, "JOB_POLL_S", 0)
    sdk, done = job_sdk()
    result = asyncio.run(make._job(sdk, {}, ("a.wav", b"x", "audio/wav"), "en-IN"))
    assert result.text == "We made dosas." and done[-1] == "delete"


@pytest.mark.parametrize(("state", "wait"), [("Failed", 120), ("Running", 0.05)])
def test_a_job_that_fails_or_hangs_raises_as_something_billed(monkeypatch, state, wait):
    monkeypatch.setattr(make, "JOB_POLL_S", 0.01)
    monkeypatch.setattr(make, "JOB_WAIT_S", wait)
    sdk, _ = job_sdk(state)
    with pytest.raises(RuntimeError):
        asyncio.run(make._job(sdk, {}, ("a.wav", b"x", "audio/wav"), "en-IN"))


def test_three_minutes_fit_the_daily_limit(live, monkeypatch):
    async def job(sdk, options, file, code):
        return type("R", (), {"transcript": "hello", "text": "Hello.", "usage": None})

    monkeypatch.setattr(make, "_job", job)
    result = asyncio.run(make.dictate(wav(1), "en", 180, ai.Ctx("stt", "u1")))
    assert result.source == "sarvam" and result.value["text"] == "Hello."
    assert rows("SELECT micro_inr AS n FROM ai_spend")[0]["n"] == 1_500_000


def test_a_tidied_clip_says_where_its_words_came_from(make_user):
    files = {"audio": ("a.wav", wav(1), "audio/wav")}
    amma = make_user("Amma").client
    said = amma.post("/api/setup/transcribe", files=files, data={"lang": "en", "tidy": "true"})
    assert said.status_code == 200 and said.json()["source"] == "fake"


def test_only_the_person_asked_may_have_a_question_read(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    asked = amma.client.get(f"/api/memories/question?g={group['id']}").json()
    path = f"/api/words/asked/{asked['id']}?lang=en"
    assert amma.client.get(path).json()["original"] == asked["question"]
    assert appa.client.get(path).status_code == 404


def test_only_fixed_questions_are_read_by_their_key(make_user):
    amma = make_user("Amma").client
    keys = [k for k in __import__("koodu.i18n").i18n.english() if k.startswith("ui.ask.")]
    line = next(k for k in keys if k.endswith(".q1"))
    assert amma.get(f"/api/words/line/{line}?lang=en").status_code == 200
    assert amma.get("/api/words/line/notif.snap.1.title?lang=en").status_code == 404
    for kind in ("caption", "elder_note", "note"):
        assert amma.get(f"/api/words/{kind}/nothing?lang=en").status_code == 404, kind

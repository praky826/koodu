"""No cap can be passed, even by requests at the same moment (R25). Amounts in millionths
of a rupee; caps from SPEC Budget."""

import asyncio
import itertools
import threading
from datetime import timedelta

import pytest
from conftest import START
from helpers import KEY, live_settings, pretend_sarvam, rows
from koodu import ai, clock, config, db
from koodu.ai import spend

RUPEE = 1_000_000
DAY = itertools.count(400)


@pytest.fixture
def live(tmp_path, fake_clock, monkeypatch):
    fake_clock.set(START + timedelta(days=3 * next(DAY)))
    live_settings(monkeypatch, tmp_path)
    env = {"SARVAM_MODE": "live", "SARVAM_API_KEY": KEY}
    config.use(config.load({"KOODU_DATA": str(tmp_path), "KOODU_TEST": "1", **env}))
    db.init()
    with pretend_sarvam() as fake:
        yield fake


def used(feature, rupees, days_ago=2, world=None):
    """An amount already in the ledger."""
    at = clock.iso(clock.now() - timedelta(days=days_ago))
    with db.write() as conn:
        n = conn.execute("SELECT count(*) FROM ai_spend").fetchone()[0]
        conn.execute(
            "INSERT INTO ai_spend(id, feature, world_id, micro_inr, state, created_at)"
            " VALUES (?, ?, ?, ?, 'final', ?)",
            (f"old{n}", feature, world, int(rupees * RUPEE), at),
        )


def hold(feature, rupees, **who):
    return spend.hold(feature, int(rupees * RUPEE), ai.Ctx(feature, **who))


@pytest.mark.covers("R25")
def test_fifty_holds_at_once_cannot_pass_the_feature_cap(live):
    start, answers = threading.Barrier(50), []

    def one():
        start.wait(30)
        answers.append(hold("describe", 1))

    threads = [threading.Thread(target=one) for _ in range(50)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(60)
    assert len(answers) == 50
    assert sum(a is not None for a in answers) == 30  # `describe` has ₹30


@pytest.mark.covers("R25")
def test_fifty_requests_at_once_cannot_pass_the_cap(live):
    used("translate_user", 190)  # of ₹200

    async def everyone():
        return await asyncio.gather(
            *(
                ai.translate(
                    f"{n:02}" + "x" * 998, "en", "kn", "translate_user", ai.Ctx("translate_user")
                )
                for n in range(50)
            )
        )

    results = asyncio.run(everyone())
    assert sorted(r.source for r in results) == ["fallback"] * 45 + ["sarvam"] * 5
    assert len(live.requests) == 5
    total = rows("SELECT sum(micro_inr) AS n FROM ai_spend WHERE state != 'released'")[0]["n"]
    assert total <= 200 * RUPEE


@pytest.mark.covers("R25")
@pytest.mark.parametrize(
    ("feature", "cap"),
    [
        ("fixed_audio", 50),
        ("dev", 250),
        ("agent", 900),
        ("stt", 130),
        ("translate_user", 200),
        ("wrapped_audio", 200),
        ("text", 25),
        ("gate", 10),
        ("describe", 30),
    ],
)
def test_each_feature_has_its_cap(live, feature, cap):
    used(feature, cap - 1)
    assert hold(feature, 1.01) is None
    assert hold(feature, 1) is not None
    assert hold(feature, 0.01) is None


@pytest.mark.covers("R25")
def test_250_rupees_a_day_across_features(live, fake_clock):
    used("agent", 200, days_ago=0)
    used("stt", 49, days_ago=0)
    assert hold("text", 1.5) is None
    assert hold("text", 1) is not None
    assert hold("gate", 0.5) is None
    assert hold("i18n", 100) is not None  # the catalogue build is the exception
    fake_clock.advance(days=1, hours=1)
    assert hold("gate", 0.5) is not None


@pytest.mark.covers("R25")
def test_the_global_cap_is_2500_whatever_it_was_spent_on(live):
    used("agent", 900)
    used("i18n", 310)
    used("anything", 1289)
    assert hold("text", 1.5) is None and hold("i18n", 1.5) is None
    assert hold("text", 1) is not None
    assert hold("text", 0.01) is None


@pytest.mark.covers("R25", "R30")
def test_a_sandbox_has_eight_rupees_and_all_of_them_three_hundred(live):
    assert hold("describe", 7.5, world_id="w1") is not None
    assert hold("text", 0.6, world_id="w1") is None
    assert hold("text", 0.5, world_id="w1") is not None
    assert hold("text", 0.5, world_id="w2") is not None
    used("sandbox", 291, world="w3")
    assert hold("text", 1, world_id="w4") is None
    assert hold("text", 1) is not None  # real people are not held back by it


@pytest.mark.covers("R25")
def test_settling_gives_back_what_was_not_used(live):
    used("gate", 9)
    first = hold("gate", 1)
    assert first and hold("gate", 0.5) is None
    spend.settle(first, 0)
    second = hold("gate", 1)
    assert second
    spend.settle(second, RUPEE // 4)
    assert hold("gate", 0.75) is not None
    assert hold("gate", 0.01) is None


@pytest.mark.covers("R25")
@pytest.mark.parametrize("before", [124, 199])
def test_a_warning_at_half_and_at_four_fifths_of_a_day(live, caplog, before):
    used("agent", before, days_ago=0)
    caplog.clear()
    assert hold("dev", 0.5) is not None
    quiet = [r for r in caplog.records if r.levelname == "WARNING"]
    assert hold("dev", 2) is not None
    loud = [r for r in caplog.records if r.levelname == "WARNING"]
    assert len(loud) > len(quiet)

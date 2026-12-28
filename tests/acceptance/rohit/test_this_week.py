"""What the team writes each week: on its days, for those who like it, and never breaking a page."""

import json
from datetime import UTC, datetime

import pytest
from koodu import config
from koodu.features.connect import service, this_week


@pytest.fixture
def pair(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    return amma, appa, make_group(amma, "Home", members=[appa])


def likes(user, *interests):
    body = {"interests": dict.fromkeys(interests, 1), "share": True, "suggest": True}
    assert user.client.put("/api/connect/profile", json=body).status_code == 200


def first(user, group):
    return user.client.get(f"/api/groups/{group['id']}/topics").json()["topics"][0]


def on(fake_clock, day):
    fake_clock.set(datetime.fromisoformat(f"{day}T06:00:00").replace(tzinfo=UTC))


def test_the_match_comes_first_for_two_who_like_cricket(pair, fake_clock):
    on(fake_clock, "2026-12-28")
    amma, appa, group = pair
    likes(amma, "cricket", "music")
    likes(appa, "cricket")
    topic = first(amma, group)
    assert topic["title"] == "India beat Sri Lanka 3-0" and topic["with"] == "Appa"
    assert topic["now"] and topic["reference"]["url"].startswith("https://")
    amma.client.post(f"/api/groups/{group['id']}/topics")
    assert not first(amma, group)["now"]  # once each, then the general topics


def test_only_for_those_who_like_it(pair, fake_clock):
    on(fake_clock, "2026-12-28")
    amma, _, group = pair
    likes(amma, "food")
    assert not first(amma, group)["now"]


@pytest.mark.parametrize(
    ("day", "title"),
    [
        ("2026-12-31", "The last days of 2026"),
        ("2027-01-01", "Happy New Year, 2027"),
        ("2027-01-11", None),
    ],
)
def test_it_comes_and_goes_with_its_days(pair, fake_clock, day, title):
    on(fake_clock, day)
    amma, _, group = pair
    likes(amma, "festivals")
    topic = first(amma, group)
    assert (topic["title"] if topic["now"] else None) == title


def test_a_mistake_in_the_file_hides_it_and_nothing_else(pair, monkeypatch, tmp_path):
    (tmp_path / "content").mkdir()
    (tmp_path / "content" / "this-week.en.json").write_text('{"items": [{"key": "x"}]}')
    amma, _, group = pair
    service.bank()
    monkeypatch.setattr(config, "ROOT", tmp_path)
    likes(amma, "cricket")
    assert this_week.items() == [] and not first(amma, group)["now"]


def test_the_file_is_whole():
    text = (config.ROOT / "content" / "this-week.en.json").read_text(encoding="utf-8")
    written = json.loads(text)["items"]
    assert this_week.items() == written
    assert len({item["key"] for item in written}) == len(written)
    for item in written:
        assert set(item["categories"]) <= set(service.CATEGORIES)
        assert item["from"] <= item["until"] and len(item["follow"]) == 2

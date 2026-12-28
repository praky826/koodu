"""The words in content/ and the features' strings: rule 1, ids, lengths, placeholders."""

import json
import re
from collections import Counter
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[2]
CONTENT, WEB = ROOT / "content", ROOT / "web" / "src"

# SPEC Notification rules, rule 1. Whole words, so "forgotten" and "missing" may stay.
BANNED = ["missed", "forgot", "waiting for you", "last chance", "streak", "streaks"]

# TASKS, "English length".
LENGTH = {
    "core": 1000,
    "photos": 500,
    "plant": 100,
    "tasks": 100,
    "setup": 900,
    "stories": 500,
    "calls": 250,
    "notify": 350,
    "wrapped": 200,
    "elder": 650,
    "demo": 200,
    "account": 1000,
}
KINDS = {
    "plant",
    *("chai", "snap", "snap_many", "call", "elder_message", "elder_call_me"),
    *("joined", "wrapped", "stage", "question", "spark"),
}


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


def bank(name: str) -> dict:
    """A content file without its notes."""
    return {k: v for k, v in load(CONTENT / f"{name}.en.json").items() if not k.startswith("_")}


def strings() -> dict[str, dict]:
    """Every strings.en.json that exists, by feature."""
    found = {"core": load(WEB / "i18n" / "strings.en.json")}
    for path in sorted((WEB / "features").glob("*/strings.en.json")):
        found[path.parent.name] = load(path)
    return found


def merged() -> dict[str, str]:
    """All English, under the keys of CONTRACTS 10."""
    out = {}
    for variants in bank("notifications").values():
        for v in variants:
            out[f"notif.{v['id']}.title"], out[f"notif.{v['id']}.body"] = v["title"], v["body"]
    for tasks in bank("tasks").values():
        for task in tasks:
            out[f"task.{task['id']}.title"] = task["title"]
            out[f"task.{task['id']}.hint"] = task["hint"]
    out |= {f"question.{q['id']}": q["text"] for q in bank("questions")["questions"]}
    out |= {f"elder.{key}": text for key, text in bank("elder").items()}
    out |= {f"wrapped_title.{t['id']}": t["text"] for t in bank("wrapped")["titles"]}
    for keys in strings().values():
        assert not out.keys() & keys.keys()
        out |= keys
    return out


@pytest.mark.covers("R22")
def test_nothing_nags():
    bad = re.compile(rf"\b({'|'.join(BANNED)})\b", re.IGNORECASE)
    assert {key: text for key, text in merged().items() if bad.search(text)} == {}


@pytest.mark.covers("R1")
def test_every_text_has_words():
    assert [key for key, text in merged().items() if not text.strip()] == []


@pytest.mark.covers("R22", "R12", "R16")
def test_ids_are_unique():
    ids = {
        "notifications": [v["id"] for vs in bank("notifications").values() for v in vs],
        "tasks": [t["id"] for ts in bank("tasks").values() for t in ts],
        "questions": [q["id"] for q in bank("questions")["questions"]],
        "wrapped": [t["id"] for t in bank("wrapped")["titles"]],
    }
    for name, found in ids.items():
        assert found and [id for id, n in Counter(found).items() if n > 1] == [], name


@pytest.mark.covers("R22")
def test_every_kind_is_there_with_a_plain_variant():
    found = bank("notifications")
    assert set(found) == KINDS
    for kind, variants in found.items():
        assert any(v.get("plain") is True for v in variants), f"{kind} has no plain variant"
        assert all(v["id"].rsplit(".", 1)[0] == kind for v in variants)


@pytest.mark.covers("R22")
def test_notifications_only_use_what_a_push_may_say():
    """Names and numbers. Never a caption, a reply or a message (rule 9)."""
    allowed = {
        "snap": {"name", "group"},
        "snap_many": {"n", "group"},
        "elder_message": {"elder", "group"},
        "elder_call_me": {"elder", "group"},
        "joined": {"name", "group"},
        "chai": set(),
        "question": set(),
    }
    for kind, variants in bank("notifications").items():
        for v in variants:
            used = set(re.findall(r"\{(\w*)\}", v["title"] + v["body"]))
            assert used <= allowed.get(kind, {"group"}), v["id"]


@pytest.mark.covers("R12")
def test_enough_tasks_for_a_week_without_repeats():
    found = bank("tasks")
    assert set(found) == {"any", "family", "friends", "cousins"}
    for type in ("family", "friends", "cousins"):
        assert len(found[type]) + len(found["any"]) >= 24, type
    assert all(t["icon"] and t["title"] and t["hint"] for ts in found.values() for t in ts)


@pytest.mark.covers("R14")
def test_wrapped_titles_are_short():
    long = [t["text"] for t in bank("wrapped")["titles"] if len(t["text"].split()) > 4]
    assert long == []


@pytest.mark.covers("R25", "R1")
def test_english_fits_the_translation_budget():
    assert sum(len(text) for text in merged().values()) <= 12000


@pytest.mark.covers("R25")
def test_each_feature_keeps_to_its_length():
    for feature, keys in strings().items():
        assert feature in LENGTH, f"unknown feature {feature}"
        assert sum(map(len, keys.values())) <= LENGTH[feature], feature


@pytest.mark.covers("R1")
def test_keys_carry_the_name_of_their_feature():
    for feature, keys in strings().items():
        prefixes = ("core.", "errors.") if feature == "core" else (f"{feature}.",)
        assert [key for key in keys if not key.startswith(prefixes)] == []


@pytest.mark.covers("R1")
def test_translations_keep_their_placeholders():
    english = merged()
    slot = re.compile(r"\{\w+\}")
    for path in sorted((WEB / "i18n").glob("*.json")):
        if path.name == "strings.en.json":
            continue
        catalogue = load(path)
        assert catalogue["_meta"]["quality"] in ("full", "draft"), path.name
        damaged = [
            key
            for key, text in catalogue.items()
            if key in english and sorted(slot.findall(text)) != sorted(slot.findall(english[key]))
        ]
        assert damaged == [], path.name

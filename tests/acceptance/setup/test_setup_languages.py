"""Languages, speech and translation for the reader (R1, R2, R24)."""

import hashlib
import json
import os
import re
import subprocess
import sys

import pytest
from helpers import let_go, live_settings, needs_live, sent_photo, wav
from koodu import clock, config, i18n

WEB = config.ROOT / "web" / "src"
SPOKEN = "This is a sample answer."  # the fake's, CONTRACTS 5


def translate(user, kind, id, lang="en"):
    return user.client.post("/api/translate", json={"kind": kind, "id": id, "lang": lang})


def transcribe(client, audio=None, lang="kn"):
    files = {"audio": ("speech", audio or wav(1), "audio/webm")}
    return client.post("/api/setup/transcribe", files=files, data={"lang": lang})


@pytest.mark.covers("R1")
def test_twenty_three_languages_without_signing_in(new_client):
    response = new_client().get("/api/languages")
    assert response.status_code == 200, f"GET /languages -> {response.status_code}"
    found = {x["code"]: x for x in response.json()}
    assert len(response.json()) == len(found) == 23
    fields = {"code", "native_name", "english_name", "set", "rtl", "catalogue"}
    assert all(set(x) == fields for x in found.values())
    assert sum(x["set"] == "A" for x in found.values()) == 11
    assert found["kn"]["native_name"] == "ಕನ್ನಡ" and found["od"]["english_name"] == "Odia"
    assert {c for c, x in found.items() if x["rtl"]} == {"ur", "ks", "sd"}
    assert found["en"]["catalogue"] == "full"
    for code, language in found.items():
        path = WEB / "i18n" / f"{code}.json"
        if code != "en":
            have = json.loads(path.read_text("utf-8"))["_meta"]["quality"] if path.exists() else 0
            assert language["catalogue"] == (have or "none"), code
    assert found["hi"]["catalogue"] != "none" and found["kn"]["catalogue"] != "none"


@pytest.mark.covers("R1")
@pytest.mark.parametrize("lang", ["hi", "kn"])
def test_hindi_and_kannada_cover_everything_built_by_now(lang):
    """Strings of the screens merged by phase 3, this feature's own, and content/."""
    path = WEB / "i18n" / f"{lang}.json"
    assert path.is_file(), f"web/src/i18n/{lang}.json is not written"
    catalogue = json.loads(path.read_text("utf-8"))
    wanted = dict(i18n.content_keys(config.ROOT))
    wanted |= json.loads((WEB / "i18n" / "strings.en.json").read_text("utf-8"))
    for feature in ("photos", "plant", "tasks", "setup"):
        strings = WEB / "features" / feature / "strings.en.json"
        if strings.is_file():
            wanted |= json.loads(strings.read_text("utf-8"))
    missing = [k for k in wanted if not catalogue.get(k, "").strip()]
    assert missing == []

    def slots(text):
        return sorted(re.findall(r"\{\w+\}", text))

    damaged = [k for k in wanted if slots(wanted[k]) != slots(catalogue[k])]
    assert damaged == []


@pytest.mark.covers("R1")
def test_a_damaged_placeholder_shows_english():
    """The files hold none, so this checks the net under them."""
    hindi = WEB / "i18n" / "hi.json"
    assert hindi.is_file(), "web/src/i18n/hi.json is not written"
    text = i18n.text("hi", "notif.snap.1.title", {"name": "Asha"})
    assert "Asha" in text and "{" not in text and text != "Asha sent a snap"


@pytest.mark.covers("R2")
def test_speech_becomes_text(make_user):
    response = transcribe(make_user("Amma").client)
    assert response.status_code == 200, f"POST /setup/transcribe -> {response.status_code}"
    assert response.json() == {"text": SPOKEN}


@pytest.mark.covers("R2")
def test_speech_limits(make_user, new_client):
    amma = make_user("Amma").client
    assert transcribe(amma).status_code == 200
    big = transcribe(amma, b"\0" * (5 * 1024 * 1024 + 1))
    assert big.status_code == 413 and big.json()["error"]["code"] == "too_big"
    assert transcribe(new_client()).status_code == 401
    assert transcribe(amma, lang="xx").status_code == 400


@pytest.mark.covers("R2")
def test_unknown_audio_lines_are_404(make_user, new_client):
    amma = make_user("Amma").client
    assert amma.get("/api/languages").status_code == 200, "setup is not built"
    for client in (amma, new_client()):
        assert client.get("/api/setup/audio/no.such.line?lang=en").status_code == 404
        assert client.get("/api/setup/audio/..%2F..%2Fkoodu.db?lang=en").status_code == 404


@pytest.mark.covers("R2")
def test_the_third_answer_is_in_no_response(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    answers = {"name": "Amma", "hobby": "Gardening", "talk_to": "Meenakshi aunty"}
    patched = amma.client.patch("/api/me", json=answers)
    assert patched.status_code == 200
    languages = amma.client.get("/api/languages")
    assert languages.status_code == 200, "setup is not built"
    bodies = [patched.text, languages.text]
    paths = ["me", "groups", f"groups/{group['id']}", "sync", "inbox", "photos/pile"]
    for person in (amma, appa):
        bodies += [person.client.get(f"/api/{path}").text for path in paths]
    assert not any("Meenakshi" in body for body in bodies)


# --- See translation --------------------------------------------------------------------


@pytest.mark.covers("R24")
def test_a_caption_is_translated_only_while_it_is_open(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma", lang="kn"), make_user("Appa")
    stranger = make_user("Stranger")
    make_group(amma, members=[appa])
    photo = sent_photo(amma, caption="ಬಿಸಿ ದೋಸೆ")
    let_go(fake_clock, tick)
    # An unopened photo shows no caption (PhotoCard), so there is none to translate yet.
    closed = translate(appa, "photo", photo)
    assert closed.status_code == 404 and "ದೋಸೆ" not in closed.text
    assert appa.client.post(f"/api/photos/{photo}/open").status_code == 200
    response = translate(appa, "photo", photo)
    assert response.status_code == 200, f"POST /translate -> {response.status_code}"
    assert response.json() == {"text": "[en] ಬಿಸಿ ದೋಸೆ"}
    assert translate(stranger, "photo", photo).status_code == 404
    assert appa.client.post(f"/api/photos/{photo}/close").status_code == 204
    assert translate(appa, "photo", photo).status_code == 404


@pytest.fixture
def written(make_user, make_group, seed):
    """A reply to Amma, a story delivered to Amma, and the grandparent's words, all
    written straight into the tables."""

    class Written:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        stranger = make_user("Stranger")
        group = make_group(amma, members=[appa, ravi])

    now = clock.iso(clock.now())
    seed(
        "reply",
        id="r1",
        on_kind="instant",
        on_id="gone",
        sender_id=Written.appa.id,
        recipient_id=Written.amma.id,
        text="ಚೆನ್ನಾಗಿದೆ",
        lang="kn",
        created_at=now,
    )
    seed(
        "story",
        id="s1",
        author_id=Written.appa.id,
        week="2026-12-20",
        text="ನನ್ನ ಕಥೆ",
        lang="kn",
        created_at=now,
    )
    seed(
        "story_delivery",
        story_id="s1",
        author_id=Written.appa.id,
        viewer_id=Written.amma.id,
        week="2026-12-20",
    )
    seed("elder", id="e1", group_id=Written.group["id"], name="Ajji", consent="yes")
    seed(
        "elder_note",
        id="n1",
        group_id=Written.group["id"],
        elder_id="e1",
        text="ಚೆನ್ನಾಗಿ ಊಟ ಮಾಡಿ",
        lang="kn",
        created_at=now,
    )
    return Written


@pytest.mark.covers("R24")
def test_replies_stories_and_the_grandparents_words(written, seed):
    amma, ravi, stranger = written.amma, written.ravi, written.stranger
    response = translate(amma, "reply", "r1", "hi")
    assert response.status_code == 200, f"POST /translate -> {response.status_code}"
    assert response.json() == {"text": "[hi] ಚೆನ್ನಾಗಿದೆ"}
    assert translate(ravi, "reply", "r1").status_code == 404

    assert translate(amma, "story", "s1").status_code == 404  # locked until she answers
    seed("story", id="s2", author_id=amma.id, week="2026-12-20", text="Mine", lang="en")
    assert translate(amma, "story", "s1").json() == {"text": "[en] ನನ್ನ ಕಥೆ"}
    assert translate(ravi, "story", "s1").status_code == 404  # no version went to him

    assert translate(ravi, "elder", "n1").json() == {"text": "[en] ಚೆನ್ನಾಗಿ ಊಟ ಮಾಡಿ"}
    for kind, id in (("reply", "r1"), ("story", "s1"), ("elder", "n1"), ("photo", "nothing")):
        assert translate(stranger, kind, id).status_code == 404


@pytest.mark.covers("R24")
def test_bad_translation_requests(written, new_client):
    assert translate(written.amma, "reply", "r1").status_code == 200
    assert translate(written.amma, "reply", "r1", "xx").status_code == 400
    assert translate(written.amma, "diary", "r1").status_code == 400
    body = {"kind": "reply", "id": "r1", "lang": "en"}
    assert new_client().post("/api/translate", json=body).status_code == 401


# --- the build tools --------------------------------------------------------------------


@pytest.mark.covers("R1", "R25")
@pytest.mark.parametrize("tool", ["i18n_build.py", "audio_build.py"])
def test_the_build_tools_only_say_what_it_would_cost(tool, tmp_path):
    script = config.ROOT / "tools" / tool
    assert script.is_file(), f"tools/{tool} is not built"

    def snapshot():
        return {
            path: hashlib.sha256(path.read_bytes()).hexdigest()
            for root in (WEB, config.ROOT / "content", config.ROOT / "web" / "public")
            for path in root.rglob("*")
            if path.is_file()
        }

    before = snapshot()
    env = os.environ | {"PYTHONUTF8": "1", "KOODU_DATA": str(tmp_path)}
    result = subprocess.run(
        [sys.executable, str(script)], env=env, capture_output=True, encoding="utf-8", timeout=120
    )
    assert result.returncode == 0, result.stderr
    assert "₹" in result.stdout and "--yes" in result.stdout
    assert snapshot() == before


class TestWithoutSarvam:
    """Live mode with SARVAM_STOP=1: every call is refused, so every fallback shows."""

    @pytest.fixture
    def settings(self, tmp_path, monkeypatch):
        return live_settings(monkeypatch, tmp_path / "data", SARVAM_STOP="1")

    @pytest.mark.covers("R2")
    def test_speech_says_type_instead(self, make_user):
        amma = make_user("Amma").client
        needs_live(amma)
        response = transcribe(amma)
        assert response.status_code == 503
        assert response.json()["error"]["code"] == "unavailable"

    @pytest.mark.covers("R24")
    def test_translation_leaves_the_original(self, written):
        needs_live(written.amma.client)
        response = translate(written.amma, "reply", "r1")
        assert response.status_code in (200, 503)
        if response.status_code == 200:
            assert response.json() == {"text": "ಚೆನ್ನಾಗಿದೆ"}

    @pytest.mark.covers("R2")
    def test_there_is_no_audio(self, make_user):
        amma = make_user("Amma").client
        needs_live(amma)
        assert amma.get("/api/languages").status_code == 200
        assert amma.get("/api/setup/audio/no.such.line?lang=en").status_code == 404

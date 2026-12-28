"""Small things people notice: a voice that plays on an iPhone, words in the right language."""

import gzip

import pytest
from koodu import languages, ranges, web
from test_memories import told
from test_messages import messages


@pytest.mark.parametrize(
    ("asked", "expected"),
    [
        (b"bytes=0-1", (0, 1)),
        (b"bytes=5-", (5, 9)),
        (b"bytes=-3", (7, 9)),
        (b"bytes=0-99", (0, 9)),
        (b"bytes=0-1,4-5", None),
        (b"bytes=-", None),
        (b"seconds=1-2", None),
        (b"bytes=5-2", None),
    ],
)
def test_which_part_is_asked_for(asked, expected):
    assert ranges.part(asked, 10) == expected


@pytest.mark.parametrize("asked", [b"bytes=10-", b"bytes=-0"])
def test_a_part_that_is_not_there(asked):
    with pytest.raises(ValueError):
        ranges.part(asked, 10)


def test_a_recording_can_be_heard_in_parts(make_user, make_group):
    amma, stranger = make_user("Amma"), make_user("Stranger")
    group = make_group(amma)
    path = f"/api/memories/{told(amma, group, visibility='private', voice=True)}/audio"
    whole = amma.client.get(path)
    assert whole.status_code == 200 and whole.headers["accept-ranges"] == "bytes"
    first = amma.client.get(path, headers={"Range": "bytes=0-1"})
    assert first.status_code == 206 and first.content == whole.content[:2]
    assert first.headers["content-range"] == f"bytes 0-1/{len(whole.content)}"
    assert first.headers["content-length"] == "2"
    beyond = amma.client.get(path, headers={"Range": f"bytes={len(whole.content)}-"})
    assert beyond.status_code == 416 and beyond.content == b""
    assert stranger.client.get(path, headers={"Range": "bytes=0-1"}).status_code == 404


@pytest.mark.parametrize(
    ("text", "own", "expected"),
    [
        ("சாப்பிட்டாயா?", "en", "ta"),
        ("ಊಟ ಆಯ್ತಾ?", "ta", "kn"),
        ("खाना खाया?", "mr", "mr"),
        ("खाना खाया?", "en", "hi"),
        ("Saptiya?", "ta", "ta"),
        ("ok அம்மா", "en", "ta"),
        ("👍", "hi", "hi"),
    ],
)
def test_typed_words_know_their_language(text, own, expected):
    assert languages.written_in(text, own) == expected


def test_a_message_keeps_the_language_it_was_typed_in(make_user, make_group):
    amma = make_user("Amma")
    group = make_group(amma)
    path = f"/api/groups/{group['id']}"
    amma.client.post(f"{path}/messages", json={"text": "சாப்பிட்டாயா?"})
    assert [m["message"]["lang"] for m in messages(amma, group)] == ["ta"]


def test_only_the_apps_own_files_are_squeezed(make_user, tmp_path, monkeypatch):
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<p>Koodu</p>")
    (tmp_path / "assets" / "a.js").write_text("let a = 1;" * 200)
    monkeypatch.setattr(web, "DIST", tmp_path)
    client = make_user("Amma").client
    squeezed = client.get("/assets/a.js", headers={"Accept-Encoding": "gzip"})
    assert squeezed.headers["content-encoding"] == "gzip" and squeezed.text.startswith("let a")
    assert int(squeezed.headers["content-length"]) < 200
    assert len(gzip.compress(squeezed.content)) < len(squeezed.content)
    plain = client.get("/assets/a.js", headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in plain.headers and plain.text == squeezed.text
    assert "content-encoding" not in client.get("/api/me").headers


def test_who_can_be_rung_and_where_you_share(make_user, make_group):
    amma, appa, stranger = make_user("Amma"), make_user("Appa"), make_user("Stranger")
    home = make_group(amma, "Home", members=[appa])
    make_group(stranger, "Elsewhere")
    near = amma.client.get("/api/people").json()
    assert set(near) == {amma.id, appa.id}
    assert near[appa.id]["name"] == "Appa" and near[appa.id]["groups"] == [home["id"]]

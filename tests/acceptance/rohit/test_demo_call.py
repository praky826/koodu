"""The demo's grandparent: a face, a call to play again, and words under it that can be read."""

import pytest


@pytest.fixture
def guest(new_client):
    client = new_client()
    assert client.post("/api/demo/start", json={"lang": "en"}).status_code in (200, 201, 204)
    group = next(g for g in client.get("/api/groups").json() if g["has_elder"])
    return client, f"/api/groups/{group['id']}/elder"


def test_the_grandparent_has_a_face_only_for_their_family(guest, make_user):
    client, path = guest
    assert client.get(client.get(path).json()["photo"]).headers["content-type"].startswith("image/")
    assert make_user("Stranger").client.get(f"{path}/photo").status_code == 404


def test_the_call_can_be_played_again_with_words_to_read(guest):
    client, path = guest
    first, again = (client.post(f"{path}/play").json() for _ in range(2))
    assert first["news"] == again["news"]
    assert first["lang"] == "ta" and any("\u0b80" <= letter <= "\u0bff" for letter in first["news"])
    assert "Thatha is still unbeaten" in first["subtitles"]["news"]


def test_what_is_told_can_also_be_seen(guest):
    """Every photo the call speaks of is one the family can open in the app."""
    client, path = guest
    said = client.post(f"{path}/play").json()["subtitles"]["news"]
    seen = client.get(path.replace("/elder", "/moments")).json()
    assert sum(m["caption"] in said for m in seen if m["caption"]) >= 2


def test_we_talked_puts_the_request_away_and_grows_the_plant(guest):
    client, path = guest
    group = path.split("/")[3]
    day = lambda: next(p["day"] for p in client.get("/api/tulsi").json() if p["group_id"] == group)  # noqa: E731
    before = day()
    assert client.get(path).json()["wants_call"] is True
    assert client.post(f"{path}/called").status_code == 204
    assert client.get(path).json()["wants_call"] is False
    assert day() > before

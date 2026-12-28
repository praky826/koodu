"""An invite says who is asking, and the others hear when someone is here."""

import re

import pytest
from koodu import db, web


@pytest.fixture
def front(tmp_path, monkeypatch):
    """The page as built, without needing a build."""
    source = (web.config.ROOT / "web" / "index.html").read_text("utf-8")
    (tmp_path / "index.html").write_text(source, "utf-8")
    monkeypatch.setattr(web, "DIST", tmp_path)


def _meta(page: str) -> dict:
    return dict(re.findall(r'property="og:(\w+)" content="([^"]*)"', page))


def _token(user, group) -> str:
    return user.client.post(f"/api/groups/{group['id']}/invites").json()["url"].rsplit("/", 1)[1]


def test_a_chat_app_shows_who_is_asking(front, make_user, make_group, new_client):
    asha = make_user("Asha")
    with db.write() as conn:
        conn.execute("UPDATE app_user SET name = 'A \"<b>' WHERE id = ?", (asha.id,))
    group = make_group(asha)
    answer = new_client().get(f"/join/{_token(asha, group)}")
    meta = _meta(answer.text)
    assert "A &quot;&lt;b&gt;" in meta["title"] and group["name"] in meta["title"]
    assert meta["image"].startswith("http") and meta["image"].endswith("/share.jpg")
    assert answer.headers["cache-control"] == "private, no-store"


def test_a_dead_link_says_nothing(front, make_user, make_group, new_client):
    asha = make_user("Asha")
    group = make_group(asha)
    token = _token(asha, group)
    asha.client.delete(f"/api/groups/{group['id']}/invites")
    for link in (token, "made-up"):
        assert _meta(new_client().get(f"/join/{link}").text)["title"] == "Koodu"
    assert _meta(new_client().get("/").text)["title"] == "Koodu"


def _told(user) -> list:
    with db.read() as conn:
        rows = conn.execute(
            "SELECT vars_json FROM push_item WHERE kind = 'joined' AND user_id = ?", (user.id,)
        ).fetchall()
    return [row["vars_json"] for row in rows]


def test_the_others_hear_that_someone_is_here(make_user, make_group, new_client, fake_clock):
    asha = make_user("Asha")
    group = make_group(asha)
    fake_clock.advance(60)
    client = new_client()
    body = {"handle": "amma", "pin": "482913", "adult": True, "invite": _token(asha, group)}
    assert client.post("/api/auth/signup", json=body).status_code == 200
    assert _told(asha) == []  # not before there is a name to say
    client.patch("/api/me", json={"name": "Amma", "setup_done": True})
    client.patch("/api/me", json={"setup_done": True})
    (told,) = _told(asha)
    assert '"Amma"' in told
    seen = [i for i in asha.client.get("/api/away").json()["items"] if i["kind"] == "joined"]
    assert [i["name"] for i in seen] == ["Amma"]
    own = client.get("/api/away").json()["items"]
    assert not [i for i in own if i["kind"] == "joined"]  # nobody came after them


@pytest.mark.parametrize("handle", ["அம்மா", "अम्मा", "ಅಜ್ಜಿ", "@అమ్మమ్మ"])
def test_a_name_in_their_own_script_signs_in(new_client, handle):
    body = {"handle": handle, "pin": "482913", "adult": True}
    assert new_client().post("/api/auth/signup", json=body).status_code == 200
    again = {"handle": handle.replace("்", "்\u200c"), "pin": "482913"}
    assert new_client().post("/api/auth/signin", json=again).status_code == 200


def test_two_scripts_in_one_name_are_refused(new_client):
    body = {"handle": "ammaஅம்மா", "pin": "482913", "adult": True}
    assert new_client().post("/api/auth/signup", json=body).status_code == 400

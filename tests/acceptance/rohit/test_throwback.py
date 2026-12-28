"""Throwback Detective: the answer stays secret, and the game stays kind and private."""

import io

import pytest
from koodu import db
from PIL import Image

ANSWER = "Our Ooty holiday"


@pytest.fixture
def family(make_user, make_group):
    amma, appa, out = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, members=[appa])
    picture = io.BytesIO()
    Image.new("RGB", (60, 40), "green").save(picture, "JPEG")
    made = amma.client.post(
        "/api/games",
        data={"g": group["id"], "answer": ANSWER, "story": "The car broke down twice."},
        files={"image": ("old.jpg", picture.getvalue(), "image/jpeg")},
    )
    assert made.status_code == 200, made.text
    return amma, appa, out, group, made.json()["id"]


def test_answer_is_secret_until_reveal(family):
    amma, appa, _, group, id = family
    urls = (f"/api/games/{id}", f"/api/groups/{group['id']}/games")
    for url in urls:
        text = appa.client.get(url).text
        assert "Ooty" not in text and "broke down" not in text
    assert appa.client.get(f"/api/words/game/{id}").status_code == 404
    assert appa.client.post(f"/api/games/{id}/reveal").status_code == 404
    assert amma.client.post(f"/api/games/{id}/reveal").status_code == 200
    seen = appa.client.get(urls[0]).json()
    assert (seen["answer"], seen["story"]) == (ANSWER, "The car broke down twice.")


def test_wrong_guess_opens_a_clue_and_is_told_to_nobody(family):
    amma, appa, _, _, id = family
    assert len(appa.client.get(f"/api/games/{id}").json()["clues"]) == 1
    wrong = appa.client.post(f"/api/games/{id}/guess", json={"text": "a wedding"}).json()
    assert not wrong["right"] and len(wrong["game"]["clues"]) == 2
    assert "answer" not in wrong["game"]
    assert "wedding" not in amma.client.get(f"/api/games/{id}").text
    right = appa.client.post(f"/api/games/{id}/guess", json={"text": "ooty HOLIDAY"}).json()
    assert right["right"] and right["game"]["answer"] == ANSWER


def test_outsiders_and_deleting(family):
    amma, appa, out, group, id = family
    paths = (f"/api/games/{id}", f"/api/games/{id}/image", f"/api/groups/{group['id']}/games")
    assert [out.client.get(p).status_code for p in paths] == [404, 404, 404]
    assert out.client.post(f"/api/games/{id}/guess", json={"text": "x"}).status_code == 404
    assert appa.client.delete(f"/api/games/{id}").status_code == 404
    assert appa.client.get(paths[1]).status_code == 200
    assert amma.client.delete(f"/api/games/{id}").status_code == 204
    assert appa.client.get(paths[1]).status_code == 404


def test_a_quest_can_ask_for_an_old_photo_and_the_week_remembers_it(family, fake_clock, tick):
    amma, appa, _, group, id = family
    quest = f"/api/groups/{group['id']}/quest"
    appa.client.get(quest)
    with db.write() as conn:
        conn.execute("UPDATE quest SET action = 'game' WHERE group_id = ?", (group["id"],))
    assert appa.client.get(quest).json()["action"] == "game"
    appa.client.post(f"/api/games/{id}/guess", json={"text": ANSWER})
    assert appa.client.get(quest).json()["state"] == "done"  # by playing, with nothing to press
    amma.client.post(f"/api/games/{id}/reveal")
    fake_clock.advance(days=4)
    tick()
    slides = appa.client.get(f"/api/groups/{group['id']}/wrap-story").json()["slides"]
    assert ANSWER in next(s["line"] for s in slides if s["type"] == "game")

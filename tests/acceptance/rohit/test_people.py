"""Profile photos, replies to moments, games in person, and the summary on Home."""

import io

from helpers import rows
from PIL import Image


def picture(colour="green"):
    data = io.BytesIO()
    Image.new("RGB", (64, 64), colour).save(data, "JPEG")
    return data.getvalue()


def moment(user, *groups, id="m1"):
    return user.client.post(
        "/api/moments",
        data={"client_id": id, "group_ids": [g["id"] for g in groups], "caption": "Hello"},
        files={"image": ("a.jpg", picture(), "image/jpeg")},
    ).json()


def test_a_photo_is_seen_only_by_your_people(make_user, make_group):
    amma, appa, stranger = make_user("Amma"), make_user("Appa"), make_user("Stranger")
    group = make_group(amma, "Home", members=[appa])
    put = amma.client.put("/api/me/photo", files={"image": ("a.jpg", picture(), "image/jpeg")})
    url = put.json()["photo"]
    members = appa.client.get(f"/api/groups/{group['id']}").json()["members"]
    assert {m["name"]: m["photo"] for m in members} == {"Amma": url, "Appa": None}
    assert appa.client.get(url).headers["content-type"] == "image/webp"
    assert stranger.client.get(url).status_code == 404
    assert amma.client.delete("/api/me/photo").status_code == 204
    assert appa.client.get(url).status_code == 404 and rows("SELECT * FROM media_file") == []


def test_what_you_call_someone_is_yours_alone(make_user, make_group):
    amma, appa = make_user("Lakshmi"), make_user("Arjun")
    group = make_group(amma, "Home", members=[appa])
    appa.client.put(f"/api/people/{amma.id}/called", json={"word": " Paati "})
    path = f"/api/groups/{group['id']}"
    mine = {m["name"]: m["called"] for m in appa.client.get(path).json()["members"]}
    assert mine == {"Lakshmi": "Paati", "Arjun": None}
    assert all(m["called"] is None for m in amma.client.get(path).json()["members"])


def test_who_someone_is_to_you_is_yours_alone_and_only_for_family(make_user, make_group):
    nila, anand, friend = make_user("Nila"), make_user("Anand"), make_user("Friend")
    home = make_group(nila, "Home", members=[anand])
    club = make_group(nila, "Club", type="friends", members=[anand, friend])

    def seen(user, group):
        members = user.client.get(f"/api/groups/{group['id']}").json()["members"]
        return {m["name"]: (m["called"], m["kin"]) for m in members}

    def say(user, person, **body):
        return user.client.put(f"/api/people/{person.id}/called", json=body).status_code

    assert seen(nila, home)["Anand"] == (None, None)  # not asked yet
    assert say(nila, anand, word="Appa", kin="father") == 204
    assert seen(nila, home)["Anand"] == ("Appa", "father")
    assert say(anand, nila, word="", kin="daughter") == 204
    assert seen(anand, home)["Nila"] == (None, "daughter")
    assert seen(anand, home)["Anand"] == (None, None)  # he is not told what she said
    # Among friends the same person is only a name, and nobody can be given a relation.
    assert set(seen(nila, club).values()) == {(None, None)}
    assert say(nila, friend, word="Pal", kin="cousin") == 404
    assert say(nila, make_user("Stranger"), kin="uncle") == 404
    assert say(nila, anand, kin="boss") in (400, 422)
    near = nila.client.get("/api/people").json()
    assert near[anand.id]["family"] == [home["id"]] and near[friend.id]["family"] == []
    assert "father" not in anand.client.get("/api/people").text
    assert say(nila, anand, word="", kin="") == 204  # asked, and left open
    assert seen(nila, home)["Anand"] == (None, "")


def test_replies_stay_in_the_courtyard_they_were_written_in(make_user, make_group):
    amma, appa, friend = make_user("Amma"), make_user("Appa"), make_user("Friend")
    home, others = (
        make_group(amma, "Home", members=[appa]),
        make_group(amma, "Others", members=[friend]),
    )
    one = moment(amma, home, others)
    path = f"/api/moments/{one['id']}/replies"
    said = appa.client.post(path, json={"g": home["id"], "text": "Lovely"}).json()
    assert [r["text"] for r in said] == ["Lovely"]
    assert [r["name"] for r in amma.client.get(f"{path}?g={home['id']}").json()] == ["Appa"]
    assert friend.client.get(f"{path}?g={others['id']}").json() == []
    assert friend.client.get(f"{path}?g={home['id']}").status_code == 404
    assert friend.client.delete(f"{path}/{said[0]['id']}").status_code == 404
    assert appa.client.delete(f"{path}/{said[0]['id']}").status_code == 204


def test_a_played_round_counts_and_says_nobody(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "Home", members=[appa])
    path = f"/api/groups/{group['id']}/play/riddles"
    assert amma.client.get(path).json() == appa.client.get(path).json()
    assert amma.client.post(f"{path}/done").status_code == 204
    # Games are gone from the courtyard, so the journal has no line for one.
    assert not [
        i
        for i in appa.client.get(f"/api/groups/{group['id']}/journal").json()["items"]
        if i["kind"] == "played"
    ]
    assert appa.client.get("/api/tulsi").json()[0]["day"] == 1  # only a task makes it older


def test_while_you_were_away_is_short_and_leaves_you_out(make_user, make_group):
    amma, appa, friend = make_user("Amma"), make_user("Appa"), make_user("Friend")
    home = make_group(amma, "Home", members=[appa, friend])
    moment(appa, home)
    amma.client.post(
        "/api/memories",
        data={
            "g": home["id"],
            "client_id": "a",
            "kind": "text",
            "text": "A secret",
            "lang": "en",
            "visibility": "private",
        },
    )
    seen = friend.client.get("/api/away").json()
    kinds = [i["kind"] for i in seen["items"]]
    assert "moments" in kinds and "memory" not in kinds and len(kinds) <= 4
    assert "moments" not in [i["kind"] for i in appa.client.get("/api/away").json()["items"]]
    assert friend.client.get("/api/away", params={"since": seen["now"]}).json()["items"] == []


def test_an_invite_shows_the_plant_and_no_names(make_user, make_group, new_client):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, "Home", members=[appa])
    url = amma.client.post(f"/api/groups/{group['id']}/invites").json()["url"]
    shown = new_client().get(f"/api/invites/{url.rsplit('/', 1)[1]}").json()
    assert (shown["species"], shown["count"], shown["initials"]) == ("tulsi", 2, ["A", "A"])
    assert "Appa" not in str(shown)


def test_an_answer_is_listed_only_for_those_who_have_the_story(make_user, make_group):
    amma, appa, other = make_user("Amma"), make_user("Appa"), make_user("Other")
    group = make_group(amma, "Home", members=[appa, other])

    def tell(user, id, **more):
        data = {"g": group["id"], "client_id": id, "kind": "text", "text": id, "lang": "en"}
        answer = user.client.post("/api/memories", data=data | more)
        assert answer.status_code == 200
        return answer.json()

    story = tell(amma, "story", visibility="selected", to=f'["{appa.id}"]')
    tell(appa, "answer", reply_to=story["id"], visibility="group")
    path = "/api/memories?replies=true"
    assert [m["words"] for m in amma.client.get(path).json()] == ["answer"]
    assert amma.client.get(path).json()[0]["to_story"]["id"] == story["id"]
    assert other.client.get(path).json() == []
    assert appa.client.get("/api/memories").json()[0]["id"] == story["id"]

"""Moments: only the chosen groups, never a hint of the others, and gone when deleted."""

import io
import json

from koodu import db
from PIL import Image


def picture() -> bytes:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), (90, 140, 70)).save(out, "JPEG")
    return out.getvalue()


def share(who, groups, client_id="one", **extra):
    return who.client.post(
        "/api/moments",
        data={"client_id": client_id, "group_ids": [g["id"] for g in groups], **extra},
        files={"image": ("a.jpg", picture(), "image/jpeg")},
    )


def points(group) -> float:
    with db.read() as conn:
        row = conn.execute(
            "SELECT pots_json FROM tulsi WHERE group_id = ?", (group["id"],)
        ).fetchone()
    return json.loads(row["pots_json"])["pots"][-1]["g"]


def test_only_the_chosen_groups_get_it(make_user, make_group):
    amma, appa, friend = make_user("Amma"), make_user("Appa"), make_user("Friend")
    family = make_group(amma, members=[appa])
    friends = make_group(amma, "Friends", "friends", members=[friend])
    sent = share(amma, [family], caption="Dosa")
    assert sent.status_code == 200 and sent.json()["groups"] == ["Family"]
    [seen] = appa.client.get(f"/api/groups/{family['id']}/moments").json()
    assert seen["caption"] == "Dosa" and seen["new"] and "groups" not in seen
    assert friend.client.get(f"/api/groups/{friends['id']}/moments").json() == []
    for path in ("", "/image", "/voice"):
        assert friend.client.get(f"/api/moments/{seen['id']}{path}").status_code == 404
    assert friend.client.put(f"/api/moments/{seen['id']}/react/love").status_code == 404
    assert appa.client.get(seen["image_url"]).status_code == 200


def test_a_group_you_are_not_in_is_refused_whole(make_user, make_group):
    amma, other = make_user("Amma"), make_user("Other")
    mine, theirs = make_group(amma), make_group(other, "Theirs")
    assert share(amma, [mine, theirs]).status_code == 404
    assert amma.client.get(f"/api/groups/{mine['id']}/moments").json() == []


def test_totals_never_show_that_it_went_elsewhere(make_user, make_group):
    amma, appa, friend = make_user("Amma"), make_user("Appa"), make_user("Friend")
    family = make_group(amma, members=[appa])
    friends = make_group(amma, "Friends", "friends", members=[friend])
    moment = share(amma, [family, friends]).json()
    friend.client.put(f"/api/moments/{moment['id']}/react/love")
    path = f"/api/moments/{moment['id']}"
    assert appa.client.get(path).json()["counts"]["love"] == 0
    assert friend.client.get(path).json()["counts"]["love"] == 1
    assert amma.client.get(path).json()["counts"]["love"] == 1


def test_delete_takes_the_files_and_only_the_sender_may(make_user, make_group, settings):
    amma, appa = make_user("Amma"), make_user("Appa")
    family = make_group(amma, members=[appa])
    moment = share(amma, [family]).json()
    assert len(list((settings.data / "kept").iterdir())) == 1
    assert appa.client.delete(f"/api/moments/{moment['id']}").status_code == 404
    assert amma.client.delete(f"/api/moments/{moment['id']}").status_code == 204
    assert list((settings.data / "kept").iterdir()) == []
    assert appa.client.get(moment["image_url"]).status_code == 404


def test_the_same_kind_twice_in_a_day_grows_once(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    family = make_group(amma, members=[appa])
    share(amma, [family])
    first = points(family)
    share(amma, [family], client_id="two")
    assert points(family) == first > 0
    moment = amma.client.get(f"/api/groups/{family['id']}/moments").json()[0]
    appa.client.put(f"/api/moments/{moment['id']}/react/love")  # someone else joins in
    assert points(family) > first

"""Sending: who gets a photo, undo, retry, limits (R5, R6, R7, R10)."""

import io
import threading
import uuid

import pytest
from helpers import (
    let_go,
    listening,
    picture,
    pushes,
    rows,
    run,
    send_photo,
    sent_photo,
    stored_files,
)
from koodu import clock, db, limits
from PIL import Image

CARD = {"id", "kind", "from", "group_id", "sent_at"}


def pile(user, group=None):
    query = f"?group_id={group['id']}" if group else ""
    response = user.client.get(f"/api/photos/pile{query}")
    assert response.status_code == 200, f"GET /photos/pile -> {response.status_code}"
    return response.json()


def snaps(user, group):
    response = user.client.get(f"/api/groups/{group['id']}/snaps")
    assert response.status_code == 200, f"GET /groups/g/snaps -> {response.status_code}"
    return response.json()["items"]


@pytest.mark.covers("R6")
def test_an_instant_reaches_everyone_once_even_in_three_shared_groups(
    make_user, make_group, fake_clock, tick
):
    amma, appa, ravi, stranger = (make_user(n) for n in ("Amma", "Appa", "Ravi", "Stranger"))
    shared = [make_group(amma, name, members=[appa]) for name in ("One", "Two")]
    shared.append(make_group(amma, "Three", "friends", members=[appa, ravi]))
    make_group(stranger, "Elsewhere")
    photo = sent_photo(amma, caption="Evening sky")
    let_go(fake_clock, tick)

    for person in (appa, ravi):
        (card,) = pile(person)
        assert set(card) == CARD
        assert (card["id"], card["kind"]) == (photo, "instant")
        assert card["from"] == {"id": amma.id, "name": "Amma"}
        assert person.client.get("/api/sync").json()["pile"] == 1
        assert "Evening sky" not in person.client.get("/api/photos/pile").text
    assert pile(appa)[0]["group_id"] in {g["id"] for g in shared}
    assert pile(ravi)[0]["group_id"] == shared[2]["id"]
    assert pile(amma) == [] and pile(stranger) == []


@pytest.mark.covers("R6")
def test_the_pile_is_oldest_first_and_can_be_kept_to_one_group(
    make_user, make_group, fake_clock, tick
):
    amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
    family = make_group(amma, members=[appa])
    friends = make_group(amma, "Friends", "friends", members=[ravi])
    first = sent_photo(appa)
    let_go(fake_clock, tick)
    second = sent_photo(ravi)
    let_go(fake_clock, tick)
    assert [card["id"] for card in pile(amma)] == [first, second]
    assert [card["id"] for card in pile(amma, family)] == [first]
    assert [card["id"] for card in pile(amma, friends)] == [second]
    assert appa.client.get(f"/api/photos/pile?group_id={friends['id']}").status_code == 404


@pytest.mark.covers("R6")
def test_an_instant_is_silent(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    with listening(appa) as heard:
        photo = sent_photo(amma, caption="Quiet")
        assert heard.types() == set()  # nothing before undo has run out
        let_go(fake_clock, tick)
        assert heard.types() == {"pile"}
    # A new plant stage or the daily nudges may still push; nothing about the photo may.
    timed = "('stage', 'chai', 'question', 'spark')"
    assert rows(f"SELECT kind FROM push_item WHERE kind NOT IN {timed}") == []
    events = rows("SELECT kind, actor_id, ref_id, group_id FROM event WHERE kind = 'photo'")
    assert events == [
        {"kind": "photo", "actor_id": amma.id, "ref_id": photo, "group_id": group["id"]}
    ]


@pytest.mark.covers("R7")
def test_a_snap_reaches_one_group_only(make_user, make_group, fake_clock, tick):
    amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
    family = make_group(amma, members=[appa])
    friends = make_group(amma, "Friends", "friends", members=[appa, ravi])
    with listening(appa) as heard:
        photo = sent_photo(amma, "snap", family, caption="Hot dosas")
        assert snaps(appa, family) == [] and pushes("snap") == []
        let_go(fake_clock, tick)
        assert "snaps" in heard.types() and "pile" not in heard.types()

    (card,) = snaps(appa, family)
    assert set(card) == CARD and card["kind"] == "snap" and card["id"] == photo
    assert card["from"]["name"] == "Amma" and card["group_id"] == family["id"]
    assert snaps(appa, friends) == [] and snaps(ravi, friends) == []
    assert ravi.client.get(f"/api/groups/{family['id']}/snaps").status_code == 404
    assert pile(appa) == [] and appa.client.get("/api/sync").json()["pile"] == 0
    (push,) = pushes("snap")
    assert (push["user_id"], push["group_id"]) == (appa.id, family["id"])
    assert "Hot dosas" not in push["vars_json"]
    assert ravi.client.post(f"/api/photos/{photo}/open").status_code == 404


@pytest.mark.covers("R7")
def test_a_snap_needs_one_of_the_senders_groups(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    make_group(amma)
    theirs = make_group(appa, "Not hers")
    assert send_photo(amma, "snap").status_code == 400
    assert send_photo(amma, "snap", theirs).status_code == 404


@pytest.mark.covers("R6", "R7")
def test_recipients_are_fixed_when_it_is_sent(make_user, make_group, fake_clock, tick):
    amma, appa, late = make_user("Amma"), make_user("Appa"), make_user("Late")
    group = make_group(amma, members=[appa])
    photo = sent_photo(amma, "snap", group)
    views = rows("SELECT viewer_id FROM photo_view WHERE photo_id = ?", photo)
    assert views == [{"viewer_id": appa.id}]
    link = amma.client.post(f"/api/groups/{group['id']}/invites").json()["url"]
    joined = late.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept")
    assert joined.status_code == 200
    let_go(fake_clock, tick)
    assert snaps(late, group) == []
    assert late.client.post(f"/api/photos/{photo}/open").status_code == 404


@pytest.mark.covers("R5")
@pytest.mark.parametrize("kind", ["instant", "snap"])
def test_undo_leaves_no_trace(make_user, make_group, fake_clock, tick, settings, kind):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    before = stored_files(settings)
    response = send_photo(amma, kind, group if kind == "snap" else None, caption="Oops")
    assert response.status_code == 200, f"POST /photos -> {response.status_code}"
    photo = response.json()["id"]
    wait = clock.parse(response.json()["undo_until"]) - clock.now()
    assert wait.total_seconds() == pytest.approx(5, abs=0.5)
    assert set(response.json()) == {"id", "undo_until"}
    assert appa.client.delete(f"/api/photos/{photo}").status_code == 404
    fake_clock.advance(4)
    assert amma.client.delete(f"/api/photos/{photo}").status_code < 300
    let_go(fake_clock, tick)

    assert pile(appa) == [] and snaps(appa, group) == [] and snaps(amma, group) == []
    assert appa.client.post(f"/api/photos/{photo}/open").status_code == 404
    for table, column in (("photo", "id"), ("photo_group", "photo_id"), ("photo_view", "photo_id")):
        assert rows(f"SELECT * FROM {table} WHERE {column} = ?", photo) == [], table
    assert rows("SELECT * FROM event") == [] and pushes("snap", "snap_many", "stage") == []
    assert stored_files(settings) == before


@pytest.mark.covers("R5")
def test_undo_ends_after_five_seconds(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma"), make_user("Appa")
    make_group(amma, members=[appa])
    photo = sent_photo(amma)
    assert pile(appa) == []
    let_go(fake_clock, tick)
    late = amma.client.delete(f"/api/photos/{photo}")
    assert late.status_code == 409 and late.json()["error"]["code"] == "conflict"
    assert len(pile(appa)) == 1


@pytest.mark.covers("R5")
def test_resending_a_client_id_makes_one_photo(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma"), make_user("Appa")
    make_group(amma, members=[appa])
    client_id = str(uuid.uuid4())
    first = sent_photo(amma, client_id=client_id)
    assert sent_photo(amma, client_id=client_id) == first
    let_go(fake_clock, tick)
    assert sent_photo(amma, client_id=client_id) == first
    let_go(fake_clock, tick)
    assert [card["id"] for card in pile(appa)] == [first]
    assert len(rows("SELECT * FROM event WHERE kind = 'photo'")) == 1


@pytest.mark.covers("R5")
def test_two_sends_of_one_client_id_at_the_same_moment(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    make_group(amma, members=[appa])
    client_id, answers = str(uuid.uuid4()), []
    threads = [
        threading.Thread(target=lambda: answers.append(send_photo(amma, client_id=client_id)))
        for _ in range(4)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert [a.status_code for a in answers] == [200] * 4
    assert len({a.json()["id"] for a in answers}) == 1
    assert len(rows("SELECT * FROM photo")) == 1


@pytest.mark.covers("R5")
def test_the_server_re_encodes_the_picture(make_user, make_group, fake_clock, tick, settings):
    amma, appa = make_user("Amma"), make_user("Appa")
    make_group(amma, members=[appa])
    before = stored_files(settings)
    photo = sent_photo(amma, file=picture((3000, 1500)))
    let_go(fake_clock, tick)
    assert appa.client.post(f"/api/photos/{photo}/open").status_code == 200
    shown = appa.client.get(f"/api/photos/{photo}/image")
    assert shown.headers["content-type"] == "image/webp"
    assert Image.open(io.BytesIO(shown.content)).size == (1280, 640)
    assert b"SecretCameraMaker" not in shown.content
    new = stored_files(settings) - before
    assert new
    for name in new:
        assert b"SecretCameraMaker" not in (settings.data / name).read_bytes()


@pytest.mark.covers("R5")
def test_a_file_that_is_not_a_picture_is_refused(make_user, make_group):
    amma = make_user("Amma")
    make_group(amma)
    assert send_photo(amma, file=b"this is not a picture").status_code == 400
    assert send_photo(amma, kind="video").status_code == 400
    assert rows("SELECT * FROM photo") == []


@pytest.mark.covers("R6")
@pytest.mark.parametrize("who_blocks", ["sender", "viewer"])
def test_a_blocked_person_is_left_out_both_ways(
    make_user, make_group, seed, fake_clock, tick, who_blocks
):
    amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
    group = make_group(amma, members=[appa, ravi])
    pair = (amma.id, appa.id) if who_blocks == "sender" else (appa.id, amma.id)
    earlier = sent_photo(amma)
    let_go(fake_clock, tick)
    assert len(pile(appa)) == 1
    seed("block", user_id=pair[0], blocked_id=pair[1])
    assert pile(appa) == []  # one that was already waiting
    assert appa.client.post(f"/api/photos/{earlier}/open").status_code == 404
    photo = sent_photo(amma, "snap", group)
    let_go(fake_clock, tick)
    assert snaps(appa, group) == [] and len(snaps(ravi, group)) == 1
    assert [p["user_id"] for p in pushes("snap")] == [ravi.id]
    assert appa.client.post(f"/api/photos/{photo}/open").status_code == 404


@pytest.mark.covers("R5")
def test_sixty_photos_a_day(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    make_group(amma)
    with db.write() as conn:
        for _ in range(59):
            limits.take(conn, "photo", amma.id)
    assert send_photo(amma).status_code == 200
    refused = send_photo(amma)
    assert refused.status_code == 429 and refused.json()["error"]["code"] == "slow_down"
    fake_clock.advance(days=1)
    assert send_photo(amma).status_code == 200


@pytest.mark.covers("R10")
def test_do_not_use_this_again_is_kept_with_the_photo(make_user, make_group):
    amma = make_user("Amma")
    make_group(amma)
    kept, once = sent_photo(amma), sent_photo(amma, no_reuse=True)
    assert {r["id"]: r["no_reuse"] for r in rows("SELECT id, no_reuse FROM photo")} == {
        kept: 0,
        once: 1,
    }


@pytest.mark.covers("R6", "R30")
def test_a_sandbox_photo_lives_in_sandbox_time(make_user, make_group, make_world, fake_clock, tick):
    world = make_world(offset_s=3 * 86400)
    amma, appa = make_user("Amma", world=world), make_user("Appa", world=world)
    make_group(amma, members=[appa])
    sent_photo(amma)
    let_go(fake_clock, tick, world)
    (card,) = pile(appa)
    ahead = clock.parse(card["sent_at"]) - clock.now()
    assert ahead.total_seconds() == pytest.approx(3 * 86400, abs=30)
    run("UPDATE world SET offset_s = offset_s + ? WHERE id = ?", 25 * 3600, world)
    tick(world)
    assert pile(appa) == [] and appa.client.get("/api/sync").json()["pile"] == 0

"""Leaving, removing, blocking, reporting and deleting an account (R27)."""

import json

import pytest
from conftest import PIN
from helpers import (
    add_elder,
    let_go,
    listening,
    local,
    mentions,
    react,
    rows,
    send_photo,
    sent_photo,
    stored_files,
)
from koodu import clock


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa = make_user("Amma"), make_user("Appa")
        meena = make_user("Meenakshi")
        group = make_group(amma, members=[appa, meena])

    return Family


def delete(user, pin=PIN):
    return user.client.request("DELETE", "/api/me", json={"pin": pin})


def leave(user, group):
    response = user.client.post(f"/api/groups/{group['id']}/leave")
    assert response.status_code < 300, f"POST /leave -> {response.status_code}"


def block(user, other):
    response = user.client.post("/api/blocks", json={"user_id": other.id})
    assert response.status_code < 300, f"POST /blocks -> {response.status_code}"


def pile(user) -> int:
    return user.client.get("/api/sync").json()["pile"]


def names(user, group) -> set[str]:
    body = user.client.get(f"/api/groups/{group['id']}").json()
    return {member["name"] for member in body["members"]}


# --- deleting an account ----------------------------------------------------------------


@pytest.mark.covers("R27")
def test_deleting_needs_the_pin(family):
    assert delete(family.meena, "000000").status_code in (400, 401, 403)
    assert family.meena.client.get("/api/me").status_code == 200
    assert delete(family.meena).status_code == 204
    assert family.meena.client.get("/api/me").status_code == 401
    body = {"handle": family.meena.handle, "pin": PIN}
    assert family.meena.client.post("/api/auth/signin", json=body).status_code == 401


@pytest.mark.covers("R27", "R11")
def test_nothing_of_the_person_remains(family, settings, seed, fake_clock, tick):
    """A life in every table: photos, tasks, stories, replies, a call, push, wrapped."""
    amma, appa, meena, group = family.amma, family.appa, family.meena, family.group
    base = f"/api/groups/{group['id']}"
    theirs = sent_photo(amma, "snap", group, caption="Garden")
    hers = sent_photo(meena, "snap", group, caption="Secret mango")
    let_go(fake_clock, tick)
    react(appa, hers, laugh=True)
    react(meena, theirs, heart=True)
    for user, photo, text in ((meena, theirs, "Meena wrote"), (appa, hers, "To Meena")):
        said = user.client.post(f"/api/photos/{photo}/reply", json={"text": text})
        assert said.status_code == 204
    assert meena.client.post(f"{base}/tasks/0/done").status_code == 200
    for user, text in ((amma, "Amma's story"), (meena, "Meena's story"), (appa, "Appa's story")):
        assert user.client.post("/api/stories", json={"text": text}).status_code == 200
    for user, other in ((meena, amma), (amma, meena)):
        circle = {"person_id": other.id, "level": "close"}
        assert user.client.put("/api/stories/circles", json=circle).status_code < 300
    for user in (meena, amma):
        assert user.client.post(f"{base}/call").status_code == 200
    for user in (meena, amma):
        assert user.client.post(f"{base}/call/leave").status_code < 300
    assert meena.client.post(f"{base}/invites").status_code == 200
    now = clock.iso(clock.now())
    seed("push_sub", endpoint="https://push.test/meena", user_id=meena.id, keys_json="{}")
    seed("push_pref", user_id=meena.id, prefs_json="{}")
    item = {"kind": "snap", "state": "sent", "created_at": now, "send_after": now, "sent_at": now}
    seed("push_item", id="i1", user_id=meena.id, vars_json="{}", **item)
    seed("push_item", id="i2", user_id=amma.id, vars_json='{"name": "Meenakshi"}', **item)
    seed("ai_cache", key="k1", kind="translate_user", value_or_file="[en] mango", created_at=now)
    seed("ai_cache", key="k2", kind="i18n", value_or_file="kept", created_at=now)
    seed("ai_spend", id="a1", feature="stt", user_id=meena.id, micro_inr=5, state="final")
    seed("report", id="r1", reporter_id=meena.id, kind="photo", ref_id=theirs, created_at=now)
    fake_clock.set(local("2026-12-26 20:00"))
    tick()
    assert "Meenakshi" in amma.client.get(f"{base}/wrapped").text
    fresh = sent_photo(meena, caption="Unopened mango")
    let_go(fake_clock, tick)
    assert pile(amma) == pile(appa) == 1
    drops = rows("SELECT * FROM plant_day ORDER BY local_date")
    files = {r["file"] for r in rows("SELECT file FROM photo WHERE owner_id = ?", meena.id)}
    files = {name.replace("\\", "/") for name in files}
    assert len(files) == 2 and files <= stored_files(settings)

    assert delete(meena).status_code == 204

    assert mentions(meena.id, meena.handle, "Meenakshi", hers, fresh) == []
    assert mentions("mango", "Meena wrote", "Meena's story", "To Meena", "push.test") == []
    assert [c["key"] for c in rows("SELECT key FROM ai_cache WHERE key IN ('k1', 'k2')")] == ["k2"]
    assert rows("SELECT * FROM plant_day ORDER BY local_date") == drops  # it never shrinks
    assert not files & stored_files(settings)
    # What the others see.
    assert pile(amma) == pile(appa) == 0
    assert amma.client.post(f"/api/photos/{fresh}/open").status_code in (404, 410)
    assert "Meenakshi" not in names(amma, group)
    wrapped = amma.client.get(f"{base}/wrapped")
    assert wrapped.status_code == 200 and "Garden" in wrapped.text
    assert amma.client.get(f"{base}/wrapped/image/{hers}").status_code == 404
    assert "Amma's story" in appa.client.get("/api/stories/week").text


@pytest.mark.covers("R27", "R4")
def test_the_group_outlives_its_creator(family):
    assert delete(family.amma).status_code == 204
    assert names(family.appa, family.group) == {"Appa", "Meenakshi"}
    assert mentions(family.amma.id) == []


@pytest.mark.covers("R27", "R18")
def test_the_grandparent_stays_while_someone_is_left(family):
    added = add_elder(family.amma, family.group)
    assert added.status_code == 200
    before = rows("SELECT phone_enc, consent, next_due FROM elder")
    assert delete(family.amma).status_code == 204
    assert rows("SELECT phone_enc, consent, next_due FROM elder") == before
    card = family.appa.client.get(f"/api/groups/{family.group['id']}/elder").json()
    assert card["name"] == "Ajji"
    assert delete(family.appa).status_code == 204
    assert rows("SELECT id FROM elder")
    assert delete(family.meena).status_code == 204  # the last one
    assert rows("SELECT * FROM elder") == []


# --- leaving and removing ---------------------------------------------------------------


@pytest.mark.covers("R27", "R6")
def test_leaving_stops_photos_at_once(family, fake_clock, tick):
    leave(family.meena, family.group)
    for photo in (send_photo(family.amma), send_photo(family.appa, "snap", family.group)):
        assert photo.status_code == 200
    let_go(fake_clock, tick)
    assert pile(family.meena) == 0 and pile(family.appa) == 1
    path = f"/api/groups/{family.group['id']}"
    for end in ("", "/snaps", "/plant", "/tasks", "/elder"):
        assert family.meena.client.get(path + end).status_code == 404
    assert family.meena.client.get("/api/groups").json() == []
    assert send_photo(family.meena, "snap", family.group).status_code == 404
    assert names(family.amma, family.group) == {"Amma", "Appa"}


@pytest.mark.covers("R27")
def test_leaving_updates_the_others_quietly(family):
    before = rows("SELECT * FROM event"), rows("SELECT * FROM push_item")
    leave(family.meena, family.group)
    assert (rows("SELECT * FROM event"), rows("SELECT * FROM push_item")) == before
    assert family.amma.client.get("/api/groups").json()[0]["count"] == 2


@pytest.mark.covers("R27", "R4")
def test_a_removed_person_cannot_come_back(family):
    link = family.amma.client.post(f"/api/groups/{family.group['id']}/invites").json()["url"]
    path = f"/api/groups/{family.group['id']}/remove"
    refused = family.appa.client.post(path, json={"user_id": family.meena.id})
    assert refused.status_code == 403  # only the creator may
    assert names(family.amma, family.group) == {"Amma", "Appa", "Meenakshi"}
    removed = family.amma.client.post(path, json={"user_id": family.meena.id})
    assert removed.status_code < 300
    group = f"/api/groups/{family.group['id']}"
    assert family.meena.client.get(group).status_code == 404
    accept = f"/api/invites/{link.rsplit('/', 1)[1]}/accept"
    assert family.meena.client.post(accept).status_code == 404
    assert names(family.amma, family.group) == {"Amma", "Appa"}


@pytest.mark.covers("R27")
def test_removing_from_outside(family, make_user):
    stranger = make_user("Stranger")
    path = f"/api/groups/{family.group['id']}"
    body = {"user_id": family.meena.id}
    assert stranger.client.post(f"{path}/remove", json=body).status_code == 404
    assert stranger.client.post(f"{path}/leave").status_code == 404
    unknown = {"user_id": stranger.id}
    assert family.amma.client.post(f"{path}/remove", json=unknown).status_code == 404
    assert names(family.amma, family.group) == {"Amma", "Appa", "Meenakshi"}
    assert family.amma.client.post(f"{path}/remove", json=body).status_code < 300


# --- blocking ---------------------------------------------------------------------------


@pytest.mark.covers("R27")
def test_blocking_hides_both_ways(family, fake_clock, tick):
    amma, appa, meena = family.amma, family.appa, family.meena
    block(amma, meena)
    for sender in (amma, meena):
        assert send_photo(sender).status_code == 200
        assert send_photo(sender, "snap", family.group).status_code == 200
    let_go(fake_clock, tick)
    assert pile(amma) == pile(meena) == 0 and pile(appa) == 2
    for user, other in ((amma, "Meenakshi"), (meena, "Amma")):
        assert other not in names(user, family.group)
        for path in (
            f"/api/groups/{family.group['id']}/snaps",
            "/api/stories/circles",
            "/api/stories/week",
        ):
            assert other not in user.client.get(path).text
    present = amma.client.post(f"/api/groups/{family.group['id']}/call").json()["present"]
    joined = meena.client.post(f"/api/groups/{family.group['id']}/call").json()["present"]
    assert (present, joined) == (["Amma"], ["Meenakshi"])


@pytest.mark.covers("R27")
def test_the_blocked_person_is_not_told(family):
    with listening(family.meena) as meena:
        block(family.amma, family.meena)
        block(family.amma, family.meena)  # repeatable
        assert "inbox" not in meena.types()
    assert rows("SELECT * FROM push_item") == []
    bodies = [family.meena.client.get(p).text for p in ("/api/me", "/api/sync", "/api/groups")]
    assert not any("block" in body.lower() for body in bodies)


@pytest.mark.covers("R27")
def test_unblocking(family, fake_clock, tick):
    block(family.amma, family.meena)
    # The blocked person cannot lift it.
    family.meena.client.delete(f"/api/blocks/{family.amma.id}")
    assert len(rows("SELECT * FROM block")) == 1
    assert family.amma.client.delete(f"/api/blocks/{family.meena.id}").status_code < 300
    assert rows("SELECT * FROM block") == []
    assert send_photo(family.amma).status_code == 200
    let_go(fake_clock, tick)
    assert pile(family.meena) == 1


@pytest.mark.covers("R27")
def test_who_can_be_blocked(family, make_user):
    block(family.amma, family.meena)
    client = family.amma.client
    assert client.post("/api/blocks", json={"user_id": family.amma.id}).status_code == 400
    stranger = make_user("Stranger")
    # Existence of people you share nothing with does not leak.
    known = client.post("/api/blocks", json={"user_id": stranger.id})
    unknown = client.post("/api/blocks", json={"user_id": "0" * 32})
    assert known.status_code == unknown.status_code


# --- reporting --------------------------------------------------------------------------


@pytest.mark.covers("R27")
def test_reporting_what_you_can_see(family, make_user, fake_clock, tick):
    amma, appa = family.amma, family.appa
    photo = sent_photo(appa, "snap", family.group, caption="Hm")
    let_go(fake_clock, tick)
    assert amma.client.post(f"/api/photos/{photo}/open").status_code == 200
    body = {"kind": "photo", "id": photo, "reason": "Not kind"}
    with listening(appa) as heard:
        sent = amma.client.post("/api/reports", json=body)
        assert sent.status_code < 300, f"POST /reports -> {sent.status_code}"
        assert heard.types() == set()
    (report,) = rows("SELECT * FROM report")
    assert (report["reporter_id"], report["kind"], report["ref_id"]) == (amma.id, "photo", photo)
    assert report["reason"] == "Not kind"
    # The reporter's name reaches nobody.
    paths = ("inbox", "sync", f"groups/{family.group['id']}/snaps")
    assert not any("Not kind" in appa.client.get(f"/api/{path}").text for path in paths)
    stranger = make_user("Stranger")
    assert stranger.client.post("/api/reports", json=body).status_code == 404
    assert len(rows("SELECT * FROM report")) == 1


@pytest.mark.covers("R27")
def test_reporting_a_reply_and_a_story(family, fake_clock, tick):
    amma, appa = family.amma, family.appa
    photo = sent_photo(amma, "snap", family.group)
    let_go(fake_clock, tick)
    react(appa, photo)
    path = f"/api/photos/{photo}/reply"
    assert appa.client.post(path, json={"text": "Rude"}).status_code == 204
    (reply,) = amma.client.get("/api/inbox").json()
    for user, text in ((appa, "Theirs"), (amma, "Mine")):
        assert user.client.post("/api/stories", json={"text": text}).status_code == 200
    (story,) = amma.client.get("/api/stories/week").json()["received"]
    for kind, id in (("reply", reply["id"]), ("story", story["id"])):
        body = {"kind": kind, "id": id, "reason": "Rude"}
        assert amma.client.post("/api/reports", json=body).status_code < 300
        assert family.meena.client.post("/api/reports", json=body).status_code == 404
    assert {r["kind"] for r in rows("SELECT * FROM report")} == {"reply", "story"}
    assert json.dumps(rows("SELECT * FROM report")).count("Rude") == 2


@pytest.mark.covers("R27", "R30")
def test_deleting_works_in_a_sandbox_too(make_user, make_group, make_world):
    world = make_world(offset_s=3600)
    guest, sample = make_user("Guest", world=world), make_user("Sample", world=world)
    make_group(sample, members=[guest])
    assert delete(guest).status_code == 204
    assert mentions(guest.id, guest.handle) == []

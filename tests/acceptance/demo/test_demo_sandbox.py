"""Try the demo (R30, R26): a private world with sample people, its own clock and an end."""

from datetime import timedelta

import pytest
from conftest import Account, settings_for
from helpers import (
    IST,
    agent_env,
    local,
    mentions,
    pretend_sarvam,
    push_service,
    rows,
    run,
    send_photo,
    stored_files,
    world_of,
)
from koodu import clock


@pytest.fixture
def start(new_client):
    """Tap "Try the demo" in a new browser."""

    def begin() -> Account:
        client = new_client()
        response = client.post("/api/demo/start")
        assert response.status_code == 200, f"POST /demo/start -> {response.status_code}"
        return Account(client, response.json())

    return begin


@pytest.fixture
def pass_time(fake_clock, tick):
    """The minutes of someone looking around: time moves and the scheduler runs."""

    def go(guest, seconds, each=lambda: None):
        world = world_of(guest.id)
        for _ in range(seconds // 5):
            fake_clock.advance(5)
            each()
            tick(world)

    return go


def advance(guest, to) -> dict:
    response = guest.client.post("/api/demo/advance", json={"to": to})
    assert response.status_code == 200, f"POST /demo/advance -> {response.status_code}"
    return response.json()


def groups(guest) -> dict:
    return {g["name"]: g for g in guest.client.get("/api/groups").json()}


def now_of(user):
    return clock.parse(user.client.get("/api/sync").json()["world"]["now"]).astimezone(IST)


@pytest.mark.covers("R30")
def test_what_a_guest_finds(start):
    guest = start()
    assert guest.me["is_demo"] is True and guest.me["setup_done"] is False
    assert guest.client.get("/api/sync").json()["world"]["is_demo"] is True
    mine = groups(guest)
    assert set(mine) == {"Family", "College friends"}
    assert all(group["count"] >= 3 for group in mine.values())
    assert [mine[n]["type"] for n in ("Family", "College friends")] == [
        "family",
        "friends",
    ]
    family = mine["Family"]
    plant = guest.client.get(f"/api/groups/{family['id']}/plant").json()
    (pot,) = plant["pots"]
    assert plant["stage"] == 0 and pot["g"] == 0  # a seed: day 1 is the guest's
    assert plant["trouble"] is None
    old = guest.client.get(f"/api/groups/{mine['College friends']['id']}/plant").json()
    assert old["stage"] == 4 and len(old["pots"]) == 2  # a full pot, and a new one
    college = mine["College friends"]["id"]
    first = rows("SELECT min(local_date) AS d FROM event WHERE group_id = ?", college)
    assert first[0]["d"] <= (now_of(guest) - timedelta(days=21)).date().isoformat()
    assert family["has_elder"] is True
    card = guest.client.get(f"/api/groups/{family['id']}/elder").json()
    assert (card["name"], card["lang"], card["news_ready"]) == ("Ajji", "kn", True)


@pytest.mark.covers("R30")
def test_two_sandboxes_and_real_people_never_meet(start, make_user, make_group):
    one, two, real = start(), start(), make_user("Real")
    make_group(real, "Real family")
    assert world_of(one.id) != world_of(two.id) and world_of(real.id) is None
    ids = [{g["id"] for g in groups(u).values()} for u in (one, two, real)]
    assert not ids[0] & ids[1] and not ids[0] & ids[2]
    assert set(groups(real)) == {"Real family"}
    for group_id in ids[0]:
        for other in (two, real):
            assert other.client.get(f"/api/groups/{group_id}").status_code == 404
            assert other.client.get(f"/api/groups/{group_id}/snaps").status_code == 404
            assert other.client.post(f"/api/groups/{group_id}/call").status_code == 404
    people = [
        {p["person_id"] for p in u.client.get("/api/stories/circles").json()} for u in (one, two)
    ]
    assert people[0] and not people[0] & people[1]
    # Every member of a sandbox group belongs to that sandbox.
    mixed = rows(
        "SELECT 1 FROM member m JOIN grp g ON g.id = m.group_id JOIN app_user u"
        " ON u.id = m.user_id WHERE g.world_id IS NOT u.world_id"
    )
    assert mixed == []


@pytest.mark.covers("R30")
def test_real_accounts_have_no_controls(make_user, new_client, fake_clock, start):
    start()
    real = make_user("Real")
    before = fake_clock.now()
    for to in ("four_pm", "next_day", "saturday"):
        refused = real.client.post("/api/demo/advance", json={"to": to})
        assert refused.status_code == 404
    assert fake_clock.now() == before == now_of(real)
    assert new_client().post("/api/demo/advance", json={"to": "four_pm"}).status_code == 401


@pytest.mark.covers("R30")
def test_the_clock_moves_only_this_sandbox(start, make_user):
    guest, other, real = start(), start(), make_user("Real")
    begin = now_of(guest)
    others = now_of(other), now_of(real)

    body = advance(guest, "four_pm")
    assert set(body) == {"pile", "inbox", "calls", "world"} and body["world"]["is_demo"] is True
    four = now_of(guest)
    assert (four.hour, four.minute) == (16, 0) and begin < four <= begin + timedelta(days=1)

    advance(guest, "next_day")
    assert (now_of(guest).date() - four.date()).days == 1

    advance(guest, "saturday")
    saturday = now_of(guest)
    assert saturday.weekday() == 5 and saturday.hour == 20
    assert timedelta(0) < saturday - four <= timedelta(days=8)

    assert (now_of(other), now_of(real)) == others
    assert guest.client.post("/api/demo/advance", json={"to": "monday"}).status_code == 400


@pytest.mark.covers("R30", "R23")
def test_four_pm_brings_instants(start, pass_time):
    guest = start()
    advance(guest, "four_pm")
    pass_time(guest, 60)
    assert guest.client.get("/api/sync").json()["pile"] >= 1
    pile = guest.client.get("/api/photos/pile").json()
    opened = guest.client.post(f"/api/photos/{pile[0]['id']}/open")
    assert opened.status_code == 200
    image = guest.client.get(f"/api/photos/{pile[0]['id']}/image")
    assert image.status_code == 200 and image.headers["content-type"] == "image/webp"


@pytest.mark.covers("R30", "R14")
def test_saturday_builds_wrapped(start):
    guest = start()
    advance(guest, "saturday")
    family = groups(guest)["Family"]
    assert family["wrapped_ready"] is True
    body = guest.client.get(f"/api/groups/{family['id']}/wrapped").json()
    kinds = [slide["type"] for slide in body["slides"]]
    assert {"intro", "laughs", "loved", "person", "plant", "summary"} == set(kinds)


@pytest.mark.covers("R30", "R13", "R11")
def test_sample_people_join_a_call_and_the_plant_grows(start, pass_time):
    guest = start()
    family = groups(guest)["Family"]
    call = f"/api/groups/{family['id']}/call"
    assert guest.client.post(call).status_code == 200
    seen = []

    def beat():
        response = guest.client.post(f"{call}/beat")
        assert response.status_code == 200
        seen.append(len(response.json()["present"]))

    pass_time(guest, 90, beat)
    assert max(seen) >= 2
    assert guest.client.post(f"{call}/leave").status_code < 300
    after = guest.client.get(f"/api/groups/{family['id']}/plant").json()
    assert after["stage"] == family["stage"] + 1
    # They hang up too, and the call is over.
    pass_time(guest, 60)
    assert guest.client.get("/api/sync").json()["calls"] == []


@pytest.mark.covers("R30", "R9")
def test_sample_people_reply(start, pass_time):
    guest = start()
    before = guest.client.get("/api/sync").json()["inbox"]
    assert send_photo(guest).status_code == 200
    pass_time(guest, 180)
    assert guest.client.get("/api/sync").json()["inbox"] > before


@pytest.mark.covers("R30", "R17")
def test_there_are_stories_to_unlock(start):
    guest = start()
    week = guest.client.get("/api/stories/week").json()
    assert week["answered"] is False and week["received"]
    assert all(card["locked"] for card in week["received"])
    after = guest.client.post("/api/stories", json={"text": "At home"}).json()
    assert not any(card["locked"] for card in after["received"])


@pytest.mark.covers("R30", "R20", "R21")
def test_the_grandparents_call_can_be_played(start):
    guest = start()
    family = groups(guest)["Family"]["id"]
    call = guest.client.post(f"/api/groups/{family}/elder/play")
    assert call.status_code == 200 and call.json()["news"]
    outcome = {
        "connected": True,
        "consent_given": True,
        "heard_news": True,
        "message": "ಊಟ ಮಾಡಿ",
        "message_confirmed": True,
        "wants_call": False,
        "stop": False,
        "duration_s": 40,
        "message_lang": "kn",
    }
    done = guest.client.post(f"/api/elder-calls/{call.json()['call_id']}/finish", json=outcome)
    assert done.status_code == 204
    items = guest.client.get(f"/api/groups/{family}/snaps").json()["items"]
    assert "ಊಟ ಮಾಡಿ" in [item.get("text") for item in items]
    again = guest.client.post(f"/api/groups/{family}/elder/play")
    assert again.status_code == 409 and again.json()["error"]["code"] == "nothing_new"


@pytest.mark.covers("R30", "R22")
def test_no_push_leaves_a_sandbox(start, pass_time):
    guest = start()
    with push_service() as service:
        phone = service.subscribe(guest)
        for to in ("four_pm", "next_day", "saturday"):
            advance(guest, to)
            pass_time(guest, 30)
        phone.wait(1, seconds=1)
        assert phone.requests == []


class TestPhonesOn:
    @pytest.fixture
    def settings(self, tmp_path, monkeypatch):
        return settings_for(
            tmp_path / "data", **agent_env(monkeypatch, "phone"), ELDER_DIAL_PUBLIC="1"
        )

    @pytest.mark.covers("R30", "R21")
    def test_no_call_leaves_a_sandbox(self, start, pass_time):
        guest = start()
        run("UPDATE elder SET next_due = '2026-12-23'")
        with pretend_sarvam() as sarvam:
            for _ in range(3):
                run("UPDATE world SET offset_s = offset_s + 86400")
                advance(guest, "four_pm")
                run("UPDATE world SET offset_s = offset_s + 7260")  # 18:01
                pass_time(guest, 10)
            assert sarvam.dialled == []


@pytest.mark.covers("R30")
def test_gone_after_48_hours(start, make_user, make_group, settings, fake_clock, tick):
    guest, real = start(), make_user("Real")
    make_group(real, "Real family")
    world = world_of(guest.id)
    everyone = [r["id"] for r in rows("SELECT id FROM app_user WHERE world_id = ?", world)]
    assert len(everyone) > 3
    fake_clock.set(local("2026-12-25 11:00"))  # 47 hours
    tick()
    assert guest.client.get("/api/me").status_code == 200
    for day in (26, 27, 28):
        fake_clock.set(local(f"2026-12-{day} 03:00"))
        tick()
    assert guest.client.get("/api/me").status_code == 401
    assert mentions(world, *everyone) == []
    assert stored_files(settings) == set()
    assert set(groups(real)) == {"Real family"}


@pytest.mark.covers("R30")
def test_twenty_an_hour_per_address(start, new_client, fake_clock):
    start()
    (counted,) = rows("SELECT * FROM rate WHERE name = 'sandbox'")
    assert counted["n"] == 1
    run("UPDATE rate SET n = 19 WHERE name = 'sandbox'")
    start()
    refused = new_client().post("/api/demo/start")
    assert refused.status_code == 429 and refused.json()["error"]["code"] == "slow_down"
    fake_clock.advance(hours=1)
    start()


@pytest.mark.covers("R11", "R30")
def test_the_guest_grows_the_tulsi_from_day_1(start):
    guest = start()
    family = groups(guest)["Family"]["id"]

    def next_day(active):
        if active:
            done = guest.client.post(f"/api/groups/{family}/tasks/1/done")
            assert done.status_code == 200
        moved = guest.client.post("/api/demo/advance", json={"to": "next_day"})
        assert moved.status_code == 200
        plant = guest.client.get(f"/api/groups/{family}/plant").json()
        return plant["pots"][0]["g"], plant["trouble"] is not None

    assert next_day(active=False) == (0, False)  # a seed waits
    assert next_day(active=True) == (27, False)
    assert next_day(active=True) == (54, False)
    assert next_day(active=False) == (41, True)  # the guest was quiet
    assert next_day(active=True) == (68, False)
    for day in range(26):
        assert next_day(active=True) == (min(800, 68 + 27 * (day + 1)), False)
    left = 800 - guest.client.get(f"/api/groups/{family}/plant").json()["pots"][0]["g"]
    for _ in range(-(-left // 27)):
        size, _ = next_day(active=True)
    assert size == 800
    assert groups(guest)["Family"]["stage"] == 4

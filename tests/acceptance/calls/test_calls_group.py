"""Call the whole group (R13): presence, the ring, what counts and what is forgotten."""

import base64
import json
import threading

import pytest
from conftest import settings_for
from helpers import everything, listening, pushes, rows, use_env
from koodu import config


class Call:
    """One person's end of a group's call."""

    def __init__(self, user, group):
        self.client, self.path = user.client, f"/api/groups/{group['id']}/call"

    def join(self) -> dict:
        response = self.client.post(self.path)
        assert response.status_code == 200, f"POST /call -> {response.status_code}"
        return response.json()

    def beat(self) -> list[str]:
        response = self.client.post(f"{self.path}/beat")
        assert response.status_code == 200, f"POST /call/beat -> {response.status_code}"
        return response.json()["present"]

    def leave(self) -> None:
        response = self.client.post(f"{self.path}/leave")
        assert response.status_code < 300, f"POST /call/leave -> {response.status_code}"


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        group = make_group(amma, members=[appa, ravi])

    return Family


def talk(fake_clock, tick, seconds, *calls):
    """Everyone's app beats every 10 seconds for this long."""
    for _ in range(seconds // 10):
        fake_clock.advance(10)
        for call in calls:
            call.beat()
        tick()


def counted(group) -> list[dict]:
    return rows("SELECT * FROM event WHERE group_id = ? AND kind = 'call'", group["id"])


def growth(group) -> int:
    """The plant's points from calls."""
    found = rows("SELECT state_json FROM plant WHERE group_id = ?", group["id"])
    return sum(pot["branch"] for row in found for pot in json.loads(row["state_json"])["pots"])


@pytest.mark.covers("R13", "R26")
def test_joining_and_leaving(family):
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    first = amma.join()
    assert first["mode"] == "fake" and first["present"] == ["Amma"]
    assert not first.get("token") and not first.get("url")
    assert sorted(appa.join()["present"]) == ["Amma", "Appa"]
    assert sorted(amma.beat()) == ["Amma", "Appa"]
    assert family.ravi.client.get("/api/sync").json()["calls"] == [family.group["id"]]
    amma.leave()
    assert appa.beat() == ["Appa"]
    appa.leave()
    assert family.ravi.client.get("/api/sync").json()["calls"] == []
    assert rows("SELECT * FROM live_call") == rows("SELECT * FROM live_presence") == []


@pytest.mark.covers("R13")
def test_two_starts_at_once_open_one_call(family):
    calls = [Call(u, family.group) for u in (family.amma, family.appa, family.ravi)]
    gate = threading.Barrier(len(calls))
    failures = []

    def start(call):
        gate.wait()
        try:
            call.join()
        except AssertionError as error:
            failures.append(str(error))

    threads = [threading.Thread(target=start, args=(call,)) for call in calls]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert failures == []
    assert len(rows("SELECT * FROM live_call")) == 1
    assert sorted(calls[0].beat()) == ["Amma", "Appa", "Ravi"]
    # One start, so nobody was rung twice.
    rung = [item["user_id"] for item in pushes("call")]
    assert len(rung) == len(set(rung))


@pytest.mark.covers("R13", "R22")
def test_everyone_else_is_rung(family, make_user):
    outsider = make_user("Outsider")
    with listening(family.appa) as appa, listening(outsider) as other:
        Call(family.amma, family.group).join()
        assert "call" in appa.types()
        assert {"type": "call", "group_id": family.group["id"]} in appa.events
        assert other.types() == set()
    queued = pushes("call")
    assert {item["user_id"] for item in queued} == {family.appa.id, family.ravi.id}
    assert {item["group_id"] for item in queued} == {family.group["id"]}
    # Not even the notification says who rang.
    assert not any("Amma" in item["vars_json"] for item in queued)
    assert not any(family.amma.id in json.dumps(item) for item in queued)
    # Joining rings nobody again.
    Call(family.appa, family.group).join()
    assert len(pushes("call")) == 2


@pytest.mark.covers("R13")
def test_the_ring_stops_when_the_call_ends(family):
    call = Call(family.amma, family.group)
    call.join()
    with listening(family.appa) as appa:
        call.leave()
        assert "call_end" in appa.types()


@pytest.mark.covers("R13")
def test_gone_after_25_seconds_without_a_beat(family, fake_clock, tick):
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    amma.join()
    appa.join()
    for _ in range(2):
        fake_clock.advance(10)
        appa.beat()
        tick()
    assert "Amma" in appa.beat()
    fake_clock.advance(6)  # Amma's last beat is 26 seconds old
    tick()
    assert appa.beat() == ["Appa"]
    with listening(family.ravi) as ravi:
        fake_clock.advance(26)
        tick()
        assert "call_end" in ravi.types()
    assert rows("SELECT * FROM live_call") == rows("SELECT * FROM live_presence") == []
    assert family.ravi.client.get("/api/sync").json()["calls"] == []


@pytest.mark.covers("R13")
def test_two_people_for_thirty_seconds_count_once_a_day(family, fake_clock, tick):
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    amma.join()
    talk(fake_clock, tick, 60, amma)  # waiting alone is not a call
    assert counted(family.group) == [] and growth(family.group) == 0
    appa.join()
    talk(fake_clock, tick, 20, amma, appa)
    assert counted(family.group) == [] and growth(family.group) == 0
    with listening(family.ravi) as ravi:
        talk(fake_clock, tick, 20, amma, appa)
        assert "plant" in ravi.types()
    (event,) = counted(family.group)
    assert (event["actor_id"], event["ref_id"]) == (None, None)
    assert growth(family.group) == 15
    talk(fake_clock, tick, 60, amma, appa)
    amma.leave()
    appa.leave()
    # A second call the same day changes nothing.
    amma.join()
    appa.join()
    talk(fake_clock, tick, 40, amma, appa)
    amma.leave()
    appa.leave()
    assert len(counted(family.group)) == 1 and growth(family.group) == 15
    # The next day counts again.
    fake_clock.advance(days=1)
    amma.join()
    appa.join()
    talk(fake_clock, tick, 40, amma, appa)
    assert len(counted(family.group)) == 2 and growth(family.group) == 30


@pytest.mark.covers("R13")
def test_thirty_seconds_are_spent_together(family, fake_clock, tick):
    """Appa for 20 seconds, then Ravi for 20: nobody was with Amma for 30."""
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    ravi = Call(family.ravi, family.group)
    amma.join()
    appa.join()
    talk(fake_clock, tick, 20, amma, appa)
    appa.leave()
    talk(fake_clock, tick, 10, amma)
    ravi.join()
    talk(fake_clock, tick, 20, amma, ravi)
    assert counted(family.group) == []
    talk(fake_clock, tick, 20, amma, ravi)
    assert len(counted(family.group)) == 1


@pytest.mark.covers("R13")
def test_one_account_on_two_devices_does_not_count(family, new_client, fake_clock, tick):
    second = new_client()
    body = {"handle": family.amma.handle, "pin": "482913"}
    assert second.post("/api/auth/signin", json=body).status_code == 200

    class Tablet:
        client = second

    phone, tablet = Call(family.amma, family.group), Call(Tablet, family.group)
    phone.join()
    assert tablet.join()["present"] == ["Amma"]
    talk(fake_clock, tick, 60, phone, tablet)
    assert counted(family.group) == [] and growth(family.group) == 0


@pytest.mark.covers("R13")
def test_nothing_is_left_of_who_was_in_it(family, fake_clock, tick):
    def snapshot():
        tables = everything().items()
        return {(name, json.dumps(row, sort_keys=True)) for name, found in tables for row in found}

    before = snapshot()
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    amma.join()
    appa.join()
    talk(fake_clock, tick, 40, amma, appa)
    amma.leave()
    appa.leave()
    tick()
    assert counted(family.group)  # it did count
    people = [x for u in (family.amma, family.appa) for x in (u.id, u.handle, u.me["name"])]
    # push_item holds who was rung, which is every other member, joined or not.
    left = [row for table, row in snapshot() - before if table not in ("push_item", "job")]
    assert not [row for row in left if any(person in row for person in people)]
    assert {i["user_id"] for i in pushes("call")} == {family.appa.id, family.ravi.id}
    # And no answer tells either.
    group = f"/api/groups/{family.group['id']}"
    for path in ("/api/sync", group, f"{group}/plant", "/api/inbox"):
        text = family.ravi.client.get(path).text.lower()
        assert "missed" not in text and "joined" not in text


@pytest.mark.covers("R13", "R27")
def test_blocked_people_do_not_see_each_others_name(family, seed):
    seed("block", user_id=family.amma.id, blocked_id=family.appa.id)
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    ravi = Call(family.ravi, family.group)
    amma.join()
    assert appa.join()["present"] == ["Appa"]
    assert sorted(ravi.join()["present"]) == ["Amma", "Appa", "Ravi"]
    assert sorted(amma.beat()) == ["Amma", "Ravi"]
    assert sorted(appa.beat()) == ["Appa", "Ravi"]


@pytest.mark.covers("R13")
def test_five_starts_an_hour_and_joining_is_free(family, fake_clock):
    amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
    for _ in range(5):
        amma.join()
        appa.join()
        appa.leave()
        amma.leave()
    refused = family.appa.client.post(appa.path)
    assert refused.status_code == 429 and refused.json()["error"]["code"] == "slow_down"
    fake_clock.advance(hours=1)
    appa.join()
    amma.join()


@pytest.mark.covers("R13")
def test_only_members_can_call(family, make_user):
    Call(family.amma, family.group).join()
    stranger = make_user("Stranger")
    path = f"/api/groups/{family.group['id']}/call"
    for end in ("", "/beat", "/leave"):
        assert stranger.client.post(path + end).status_code == 404


@pytest.mark.covers("R13", "R30")
def test_a_sandbox_call_counts_on_its_own_day(make_user, make_group, make_world, fake_clock, tick):
    world = make_world(offset_s=3 * 86400)
    amma, appa = make_user("Amma", world=world), make_user("Appa", world=world)
    group = make_group(amma)
    link = amma.client.post(f"/api/groups/{group['id']}/invites").json()["url"]
    assert appa.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept").status_code == 200
    calls = Call(amma, group), Call(appa, group)
    for call in calls:
        call.join()
    for _ in range(4):
        fake_clock.advance(10)
        for call in calls:
            call.beat()
        tick(world)
    (event,) = counted(group)
    assert event["local_date"] == "2026-12-26"


@pytest.mark.covers("R13", "R26")
@pytest.mark.parametrize("left_out", ["LIVEKIT_URL", "LIVEKIT_API_KEY", "LIVEKIT_API_SECRET"])
def test_livekit_without_its_keys_refuses_to_start(tmp_path, left_out):
    assert (config.ROOT / "server/koodu/features/calls").is_dir(), "calls is not built"
    keys = {"LIVEKIT_URL": "wss://x.test", "LIVEKIT_API_KEY": "k", "LIVEKIT_API_SECRET": "s"}
    with pytest.raises(config.ConfigError, match=left_out):
        settings_for(tmp_path, CALL_MODE="livekit", **(keys | {left_out: ""}))


class TestLiveKit:
    """Made-up keys: a token is only signed, so nothing is contacted by joining."""

    @pytest.fixture
    def settings(self, tmp_path, monkeypatch):
        env = use_env(
            monkeypatch,
            CALL_MODE="livekit",
            LIVEKIT_URL="wss://livekit.test",
            LIVEKIT_API_KEY="made-up-key",
            LIVEKIT_API_SECRET="s" * 40,
        )
        return settings_for(tmp_path / "data", **env)

    @pytest.mark.covers("R13")
    def test_the_room_gets_a_random_identity(self, family):
        def claims(answer):
            payload = answer["token"].split(".")[1]
            return json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))

        amma, appa = Call(family.amma, family.group), Call(family.appa, family.group)
        first, other = amma.join(), appa.join()
        assert first["mode"] == "livekit" and first["url"] == "wss://livekit.test"
        amma.leave()
        again = amma.join()
        tokens = [claims(answer) for answer in (first, other, again)]
        assert len({token["sub"] for token in tokens}) == 3
        for token in tokens:
            text = json.dumps(token)
            assert not any(x in text for x in (family.amma.id, family.appa.id, family.amma.handle))
            assert family.group["id"] not in text
        assert tokens[0]["video"]["room"] == tokens[1]["video"]["room"]
        assert family.amma.client.get("/api/health").json()["calls"] == "livekit"

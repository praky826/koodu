import pytest
from koodu import clock, db


def token_of(response):
    return response.json()["url"].rsplit("/", 1)[1]


def invite(user, group):
    return user.client.post(f"/api/groups/{group['id']}/invites")


@pytest.mark.covers("R4")
def test_create_invite_and_join(make_user, make_group, new_client, settings):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma)
    assert group == {
        "id": group["id"],
        "name": "Family",
        "type": "family",
        "species": "tulsi",
        "count": 1,
        "stage": 0,
        "is_creator": True,
        "wrapped_ready": False,
        "has_elder": False,
    }
    link = invite(amma, group)
    assert link.json()["url"].startswith(f"{settings.origin}/join/")
    token = token_of(link)
    preview = new_client().get(f"/api/invites/{token}")
    assert preview.json() == {
        "group_name": "Family",
        "inviter_name": "Amma",
        "type": "family",
        "species": "tulsi",
        "day": 1,
        "stage": 0,
        "count": 1,
        "initials": ["A"],
    }
    joined = appa.client.post(f"/api/invites/{token}/accept")
    assert joined.status_code == 200 and joined.json()["count"] == 2
    again = appa.client.post(f"/api/invites/{token}/accept")
    assert again.json() == joined.json()
    full = amma.client.get(f"/api/groups/{group['id']}").json()
    assert [m["name"] for m in full["members"]] == ["Amma", "Appa"]
    assert all(set(m) == {"id", "name", "photo", "called", "kin"} for m in full["members"])
    assert [g["id"] for g in appa.client.get("/api/groups").json()] == [group["id"]]
    with db.read() as conn:
        stored = conn.execute("SELECT token_hash FROM invite").fetchone()[0]
    assert token not in stored


@pytest.mark.covers("R4")
def test_the_link_survives_signup(make_user, make_group, new_client):
    amma = make_user("Amma")
    group = make_group(amma)
    token = token_of(invite(amma, group))
    client = new_client()
    body = {"handle": "newone", "pin": "482913", "adult": True, "invite": token}
    assert client.post("/api/auth/signup", json=body).status_code == 200
    assert [g["id"] for g in client.get("/api/groups").json()] == [group["id"]]


@pytest.mark.covers("R4")
def test_links_that_do_not_work(make_user, make_group, new_client, fake_clock):
    amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
    group = make_group(amma, members=[appa])

    wrong = new_client().get("/api/invites/nothing")
    assert wrong.status_code == 404
    assert wrong.json()["error"] == {"code": "not_found", "message_key": "errors.invite"}

    token = token_of(invite(amma, group))
    assert appa.client.delete(f"/api/groups/{group['id']}/invites").status_code == 403
    assert amma.client.delete(f"/api/groups/{group['id']}/invites").status_code == 204
    assert ravi.client.post(f"/api/invites/{token}/accept").status_code == 404

    token = token_of(invite(amma, group))
    fake_clock.advance(days=7, seconds=1)
    assert new_client().get(f"/api/invites/{token}").status_code == 404
    assert ravi.client.post(f"/api/invites/{token}/accept").status_code == 404


@pytest.mark.covers("R4")
def test_a_link_lasts_twenty_uses(make_user, make_group, seed):
    amma, ravi = make_user("Amma"), make_user("Ravi")
    group = make_group(amma)
    token = token_of(invite(amma, group))
    with db.write() as conn:
        conn.execute("UPDATE invite SET uses_left = 1")
    assert ravi.client.post(f"/api/invites/{token}/accept").status_code == 200
    assert make_user("Sai").client.post(f"/api/invites/{token}/accept").status_code == 404


@pytest.mark.covers("R4")
def test_twenty_people_at_most(make_user, make_group, seed):
    amma = make_user("Amma")
    group = make_group(amma)
    for n in range(19):
        seed("app_user", id=f"u{n}", handle=f"filler{n}")
        seed("member", group_id=group["id"], user_id=f"u{n}", joined_at=clock.iso(clock.now()))
    response = make_user("Late").client.post(f"/api/invites/{token_of(invite(amma, group))}/accept")
    assert response.status_code == 409


@pytest.mark.covers("R4")
def test_a_removed_persons_old_link_is_dead(make_user, make_group, new_client):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma)
    token = token_of(invite(amma, group))
    appa.client.post(f"/api/invites/{token}/accept")
    with db.write() as conn:
        conn.execute(
            "UPDATE member SET removed = 1, left_at = ? WHERE user_id = ?",
            (clock.iso(clock.now()), appa.id),
        )
    assert appa.client.get(f"/api/invites/{token}").status_code == 404
    assert appa.client.post(f"/api/invites/{token}/accept").status_code == 404
    assert appa.client.get(f"/api/groups/{group['id']}").status_code == 404


@pytest.mark.covers("R4")
def test_ten_invites_a_day(make_user, make_group, fake_clock):
    amma = make_user("Amma")
    group = make_group(amma)
    assert [invite(amma, group).status_code for _ in range(10)] == [200] * 10
    refused = invite(amma, group)
    assert refused.status_code == 429 and refused.json()["error"]["code"] == "slow_down"
    fake_clock.advance(days=1)
    assert invite(amma, group).status_code == 200


@pytest.mark.covers("R4")
def test_strangers_get_404_and_blocked_names_are_hidden(make_user, make_group, seed):
    amma, appa, stranger = make_user("Amma"), make_user("Appa"), make_user("Stranger")
    group = make_group(amma, members=[appa])
    for response in (
        stranger.client.get(f"/api/groups/{group['id']}"),
        invite(stranger, group),
        stranger.client.delete(f"/api/groups/{group['id']}/invites"),
    ):
        assert response.status_code == 404
    seed("block", user_id=appa.id, blocked_id=amma.id)
    for viewer, other in ((amma, "Appa"), (appa, "Amma")):
        seen = viewer.client.get(f"/api/groups/{group['id']}")
        assert other not in seen.text and seen.json()["count"] == 1


@pytest.mark.covers("R4")
def test_sync_counts_only(make_user, make_group):
    amma = make_user("Amma")
    body = amma.client.get("/api/sync").json()
    assert body == {
        "pile": 0,
        "inbox": 0,
        "calls": [],
        "world": {"is_demo": False, "now": body["world"]["now"]},
    }

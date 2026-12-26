"""A play inside the app happens on a member's own phone, so blocking holds there too."""

import pytest
from helpers import add_elder, let_go, sent_photo


@pytest.mark.covers("R19", "R27")
@pytest.mark.parametrize("who_blocks", ["player", "sender"])
def test_a_play_tells_nothing_of_a_blocked_person(
    make_user, make_group, fake_clock, tick, who_blocks
):
    amma, appa = make_user("Amma"), make_user("Appa")
    ravi = make_user("Ravi")
    group = make_group(amma, members=[appa, ravi])
    assert add_elder(amma, group).status_code == 200
    sent_photo(ravi, caption="Secret rangoli")
    sent_photo(appa, caption="Evening walk")
    let_go(fake_clock, tick)
    blocker, blocked = (amma, ravi) if who_blocks == "player" else (ravi, amma)
    assert blocker.client.post("/api/blocks", json={"user_id": blocked.id}).status_code == 204

    path = f"/api/groups/{group['id']}/elder/play"
    heard = amma.client.post(path).json()
    assert "Evening walk" in heard["news"]
    assert "Ravi" not in heard["news"] and "rangoli" not in heard["news"]
    # Someone with no block still hears everything.
    assert "rangoli" in appa.client.post(path).json()["news"]


@pytest.mark.covers("R19", "R27")
def test_what_was_left_out_is_still_news(make_user, make_group, fake_clock, tick):
    amma, ravi = make_user("Amma"), make_user("Ravi")
    group = make_group(amma, members=[ravi])
    assert add_elder(amma, group).status_code == 200
    sent_photo(ravi, caption="Secret rangoli")
    let_go(fake_clock, tick)
    assert amma.client.post("/api/blocks", json={"user_id": ravi.id}).status_code == 204
    path = f"/api/groups/{group['id']}/elder"
    call = amma.client.post(f"{path}/play").json()  # the first call asks, and tells nothing
    assert call["kind"] == "consent" and "rangoli" not in call["news"]
    heard = {
        "connected": True,
        "consent_given": True,
        "heard_news": True,
        "message": "",
        "message_confirmed": False,
        "wants_call": False,
        "stop": False,
        "duration_s": 60,
        "message_lang": "en",
    }
    finish = f"/api/elder-calls/{call['call_id']}/finish"
    assert amma.client.post(finish, json=heard).status_code == 204
    # Ravi's photo was not told, so it is still waiting for someone who may hear it.
    assert "rangoli" in ravi.client.post(f"{path}/play").json()["news"]

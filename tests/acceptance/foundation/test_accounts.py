import threading

import pytest

PIN = "482913"


def signup(client, handle="asha", **changes):
    body = {"handle": handle, "pin": PIN, "adult": True} | changes
    return client.post("/api/auth/signup", json=body)


def signin(client, handle="asha", pin=PIN):
    return client.post("/api/auth/signin", json={"handle": handle, "pin": pin})


@pytest.mark.covers("R3")
def test_signup_needs_only_handle_pin_and_age_tick(new_client):
    client = new_client()
    response = signup(client, lang="kn", tz="Asia/Kolkata")
    assert response.status_code == 200
    me = response.json()
    assert set(me) == {
        "id",
        "handle",
        "name",
        "hobby",
        "lang",
        "voice_lang",
        "tz",
        "is_demo",
        "setup_done",
    }
    assert (me["handle"], me["lang"], me["is_demo"], me["setup_done"]) == (
        "asha",
        "kn",
        False,
        False,
    )
    assert len(me["id"]) == 32
    cookie = response.headers["set-cookie"].lower()
    assert "koodu_s=" in cookie and "httponly" in cookie and "samesite=lax" in cookie
    assert f"max-age={180 * 86400}" in cookie and "secure" not in cookie
    assert client.get("/api/me").json() == me


@pytest.mark.covers("R3")
@pytest.mark.parametrize(
    "changes",
    [
        {"adult": False},
        {"adult": "yes"},
        {"pin": "12345"},
        {"pin": "abcdef"},
        {"handle": "a b"},
        {"lang": "xx"},
        {"tz": "Mars/Olympus"},
    ],
)
def test_bad_signups_are_refused(new_client, changes):
    response = signup(new_client(), **({"handle": "asha"} | changes))
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "invalid"


@pytest.mark.covers("R3")
def test_a_handle_is_taken_once(new_client):
    assert signup(new_client()).status_code == 200
    response = signup(new_client(), handle="Asha")
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "conflict"


@pytest.mark.covers("R3")
def test_five_wrong_pins_lock_for_fifteen_minutes(new_client, fake_clock):
    signup(new_client())
    client = new_client()
    for _ in range(4):
        assert signin(client, pin="000000").status_code == 401
    assert signin(client, pin="000000").status_code == 429
    assert signin(client).status_code == 429
    fake_clock.advance(minutes=14)
    assert signin(client).status_code == 429
    fake_clock.advance(minutes=2)
    assert signin(client).status_code == 200


@pytest.mark.covers("R3")
def test_parallel_guesses_get_no_extra_tries(new_client):
    signup(new_client())
    codes: list[int] = []
    clients = [new_client() for _ in range(12)]
    threads = [
        threading.Thread(target=lambda c=c: codes.append(signin(c, pin="000000").status_code))
        for c in clients
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert codes.count(401) == 4 and codes.count(429) == 8


@pytest.mark.covers("R3")
def test_signout_ends_the_session_and_talk_to_is_never_returned(make_user):
    asha = make_user("Asha")
    patched = asha.client.patch("/api/me", json={"talk_to": "my grandmother", "hobby": "chess"})
    assert patched.status_code == 200
    assert "grandmother" not in patched.text + asha.client.get("/api/me").text
    old = asha.client.cookies.get("koodu_s")
    assert asha.client.post("/api/auth/signout").status_code == 204
    asha.client.cookies.set("koodu_s", old)
    assert asha.client.get("/api/me").status_code == 401

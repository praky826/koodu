"""Notification rules 2 to 9 and the 4 pm nudge (R22, R23), read off a push service."""

import json
from datetime import timedelta

import pytest
from helpers import local, push_service, pushes, rows, variants, which
from koodu import config, db, notify_queue

KINDS = ("chai", "snap", "call", "elder", "wrapped", "stage", "question", "spark")
OWN = {"chai": False, "question": False, "spark": False}  # what this feature sends unasked
NEVER = ("missed", "forgot", "waiting for you", "last chance", "streak")


@pytest.fixture
def service(new_client):
    with push_service() as made:
        yield made


@pytest.fixture
def push(new_client):
    """notify_queue.push, as another feature calls it. {group} is always filled in."""

    def send(kind, *users, group=None, dedupe=None, **vars):
        if group:
            vars["group"] = group["name"]
        with db.write() as conn:
            notify_queue.push(
                conn, kind, [u.id for u in users], group and group["id"], vars, dedupe
            )

    return send


def prefer(user, **changes):
    now = user.client.get("/api/push/prefs")
    assert now.status_code == 200, f"GET /push/prefs -> {now.status_code}"
    done = user.client.put("/api/push/prefs", json=now.json() | changes)
    assert done.status_code < 300, f"PUT /push/prefs -> {done.status_code}"


@pytest.fixture
def person(make_user, service):
    """A user with a phone. Unless told otherwise nothing is sent that a test did not ask for."""

    def make(name="Asha", quiet=True, **kwargs):
        user = make_user(name, **kwargs)
        user.phone = service.subscribe(user)
        if quiet:
            prefer(user, **OWN)
        return user

    return make


def got(user, kind, **vars) -> list[str]:
    """Which variants of this kind reached the phone, in order."""
    lang = user.me["lang"]
    return [id for m in user.phone.messages if (id := which(m, kind, lang, vars))]


@pytest.mark.covers("R22")
def test_a_queued_push_is_delivered_at_the_next_tick(person, make_group, push, tick):
    asha = person()
    group = make_group(asha)
    push("snap", asha, group=group, name="Ravi")
    tick()
    tick()
    (message,) = asha.phone.messages
    assert which(message, "snap", vars={"name": "Ravi", "group": "Family"})
    assert f"/g/{group['id']}/snaps" in message
    (item,) = pushes("snap")
    assert item["state"] == "sent" and item["sent_at"] and item["variant"].startswith("snap.")


@pytest.mark.covers("R22")
@pytest.mark.parametrize(
    ("kind", "ttl", "path"),
    [
        ("chai", 3600, "/camera?ritual=1"),
        ("snap", 21600, "/g/{g}/snaps"),
        ("elder_message", 21600, "/g/{g}/snaps"),
        ("elder_call_me", 21600, "/g/{g}/snaps"),
        ("wrapped", 21600, "/g/{g}/wrapped"),
        ("question", 21600, "/stories"),
        ("call", 45, "/g/{g}"),
        ("stage", 21600, "/g/{g}"),
        ("spark", 21600, "/g/{g}"),
    ],
)
def test_life_and_link_of_each_kind(person, make_group, push, tick, fake_clock, kind, ttl, path):
    fake_clock.advance(minutes=30)  # past the hour in which a real spark could still go out
    asha = person(quiet=False)
    group = make_group(asha)
    vars = {"name": "Ravi", "group": "Family", "elder": "Ajji"}
    with db.write() as conn:
        about = None if kind in ("chai", "question") else group["id"]
        notify_queue.push(conn, kind, [asha.id], about, vars)
    tick()
    asha.phone.wait(1)
    (message,) = asha.phone.messages
    assert which(message, kind, vars=vars)
    assert asha.phone.ttls == [ttl]
    link = path.format(g=group["id"])
    assert f'{link}"' in message, f"{message} does not open {link}"
    assert "{" not in "".join(_strings(json.loads(message)))


def _strings(value):
    if isinstance(value, dict):
        for part in value.values():
            yield from _strings(part)
    elif isinstance(value, list):
        for part in value:
            yield from _strings(part)
    elif isinstance(value, str):
        yield value


# --- rule 3 and 5: at most 3 a day, 90 minutes apart, best first -----------------------


@pytest.mark.covers("R22")
def test_ninety_minutes_apart_and_three_a_day(person, make_group, push, tick, fake_clock):
    asha = person()
    group = make_group(asha)

    def at(time, name):
        fake_clock.set(local(f"2026-12-23 {time}"))
        push("elder_message", asha, group=group, elder=name)
        tick()
        return len(asha.phone.messages)

    assert at("12:00", "One") == 1
    assert at("13:29", "Two") == 1  # too soon, dropped
    assert at("13:31", "Three") == 2
    assert at("15:02", "Four") == 3
    assert at("17:00", "Five") == 3  # the fourth
    fake_clock.set(local("2026-12-24 08:30"))
    tick()
    assert len(asha.phone.messages) == 3  # dropped ones never come later
    fake_clock.set(local("2026-12-24 12:00"))
    push("elder_message", asha, group=group, elder="Seven")
    tick()
    assert len(asha.phone.messages) == 4  # a new day


@pytest.mark.covers("R22")
def test_calls_are_exempt_from_both(person, make_group, push, tick):
    asha = person()
    group = make_group(asha)
    push("snap", asha, group=group, name="Ravi")
    tick()
    for n in range(4):
        push("call", asha, group=group)
        asha.phone.wait(n + 2)
    assert len(asha.phone.messages) == 5


ORDER = ["elder_call_me", "elder_message", "wrapped", "snap", "chai", "stage", "question", "spark"]


@pytest.mark.covers("R22")
@pytest.mark.parametrize(("better", "worse"), list(zip(ORDER, ORDER[1:], strict=False)))
def test_the_better_kind_wins(person, make_group, tick, fake_clock, better, worse):
    fake_clock.advance(minutes=30)  # past the hour in which a real spark could still go out
    asha = person(quiet=False)
    group = make_group(asha)
    vars = {"name": "Ravi", "group": "Family", "elder": "Ajji", "n": 2}
    with db.write() as conn:  # both are there at the same tick, the worse one first
        for kind in (worse, better):
            notify_queue.push(conn, kind, [asha.id], group["id"], vars)
    tick()
    (message,) = asha.phone.messages
    assert which(message, better, vars=vars), f"{worse} was sent before {better}"
    tick()
    assert len(asha.phone.messages) == 1
    assert [i["state"] for i in pushes(worse)] == ["dropped"]


# --- rule 4: quiet hours ----------------------------------------------------------------


@pytest.mark.covers("R22")
@pytest.mark.parametrize("tz", ["Asia/Kolkata", "America/New_York", "Australia/Sydney"])
def test_quiet_hours_follow_the_person(person, make_group, push, tick, fake_clock, tz):
    asha = person(tz=tz)
    group = make_group(asha)

    def snap_at(when):
        fake_clock.set(local(when, tz))
        push("snap", asha, group=group, name="Ravi")
        tick()
        return len(asha.phone.messages)

    assert snap_at("2026-12-23 21:25") == 1
    assert snap_at("2026-12-23 23:30") == 1
    assert snap_at("2026-12-24 07:55") == 1
    fake_clock.set(local("2026-12-24 09:00", tz))
    tick()
    assert len(asha.phone.messages) == 1  # dropped, not kept for the morning
    assert snap_at("2026-12-24 09:05") == 2


@pytest.mark.covers("R22")
@pytest.mark.parametrize("kind", ["wrapped", "elder_message", "elder_call_me"])
def test_three_kinds_wait_until_nine(person, make_group, push, tick, fake_clock, kind):
    asha = person()
    group = make_group(asha)
    vars = {"group": "Family", "elder": "Ajji"}
    fake_clock.set(local("2026-12-23 22:00"))
    push(kind, asha, group=group, **vars)
    tick()
    for when in ("2026-12-24 08:05", "2026-12-24 08:59"):
        fake_clock.set(local(when))
        tick()
        assert asha.phone.messages == []
    fake_clock.set(local("2026-12-24 09:00"))
    tick()
    assert len(got(asha, kind, **vars)) == 1


@pytest.mark.covers("R22")
def test_only_a_live_call_gets_through_at_night(person, make_group, push, tick, fake_clock):
    asha, ravi = person(), person("Ravi")
    group = make_group(asha, members=[ravi])
    prefer(ravi, muted_groups=[group["id"]])
    fake_clock.set(local("2026-12-23 23:30"))
    push("call", asha, ravi, group=group)
    asha.phone.wait(1)
    tick()
    assert len(got(asha, "call", group="Family")) == 1
    assert ravi.phone.messages == []


# --- rule 6: snaps are bundled ----------------------------------------------------------


@pytest.mark.covers("R22")
def test_snaps_of_an_hour_become_one_push(person, make_group, push, tick, fake_clock):
    asha = person()
    group = make_group(asha)
    for name in ("Ravi", "Divya", "Appa"):
        push("snap", asha, group=group, name=name)
    tick()
    (message,) = asha.phone.messages
    assert which(message, "snap_many", vars={"group": "Family", "n": 3})
    fake_clock.advance(minutes=50)
    push("snap", asha, group=group, name="Ravi")
    tick()
    assert len(asha.phone.messages) == 1


# --- rule 7: spark ----------------------------------------------------------------------


@pytest.mark.covers("R22")
def test_spark_at_most_twice_a_week(person, make_group, tick, fake_clock):
    asha = person(quiet=False)
    prefer(asha, chai=False, question=False)
    make_group(asha)
    days = []
    for day in range(28, 35):  # Monday 28 December to Sunday 3 January
        when = local("2026-12-01 10:59") + timedelta(days=day - 1)
        fake_clock.set(when)
        tick()
        before = len(asha.phone.messages)
        fake_clock.advance(minutes=1)
        tick()
        if len(asha.phone.messages) > before:
            days.append(day)
            assert which(asha.phone.messages[-1], "spark", vars={"group": "Family"})
        fake_clock.advance(hours=3)
        tick()
    assert 1 <= len(days) <= 2, days


@pytest.mark.covers("R22")
def test_spark_only_on_days_with_no_other_push(person, make_group, push, tick, fake_clock):
    asha = person(quiet=False)
    prefer(asha, chai=False, question=False)
    group = make_group(asha)
    for day in range(28, 35):
        base = local("2026-12-01 08:30") + timedelta(days=day - 1)
        fake_clock.set(base)
        push("stage", asha, group=group)
        tick()
        fake_clock.set(base.replace(hour=11, minute=0))
        tick()
    assert got(asha, "spark", group="Family") == []
    assert len(got(asha, "stage", group="Family")) == 7


# --- rule 8 and R23: 4 pm ---------------------------------------------------------------


@pytest.fixture
def chai(person):
    def make(name="Asha", **kwargs):
        user = person(name, quiet=False, **kwargs)
        prefer(user, question=False, spark=False)
        return user

    return make


@pytest.mark.covers("R23")
@pytest.mark.parametrize("tz", ["Asia/Kolkata", "Europe/London", "America/New_York"])
def test_one_nudge_at_four_in_the_persons_own_time(chai, make_group, tick, fake_clock, tz):
    asha = chai(tz=tz)
    for name in ("Family", "Friends", "Cousins"):
        make_group(asha, name)
    fake_clock.set(local("2026-12-24 15:59", tz))
    tick()
    assert got(asha, "chai") == []
    fake_clock.set(local("2026-12-24 16:00", tz))
    tick()
    tick()
    assert len(got(asha, "chai")) == 1
    fake_clock.advance(minutes=20)
    tick()
    assert len(got(asha, "chai")) == 1


@pytest.mark.covers("R23")
@pytest.mark.parametrize(("up_again", "sent"), [("16:10", 1), ("16:29", 1), ("16:31", 0)])
def test_after_downtime(chai, make_group, tick, fake_clock, up_again, sent):
    asha = chai()
    make_group(asha)
    fake_clock.set(local("2026-12-24 15:50"))
    tick()
    fake_clock.set(local(f"2026-12-24 {up_again}"))
    tick()
    tick()
    assert len(got(asha, "chai")) == sent
    fake_clock.set(local("2026-12-25 16:00"))  # and the day after is as usual
    tick()
    assert len(got(asha, "chai")) == sent + 1


def _afternoons(user, fake_clock, tick, first, days):
    """How many nudges came in these days."""
    before = len(got(user, "chai"))
    for day in range(days):
        fake_clock.set(local("2027-01-01 16:00") + timedelta(days=first + day))
        tick()
    return len(got(user, "chai")) - before


@pytest.mark.covers("R22", "R23")
def test_backing_off_and_coming_back(chai, make_group, tick, fake_clock):
    asha = chai()
    make_group(asha)
    assert _afternoons(asha, fake_clock, tick, 0, 5) == 5
    # Two a week until ten went unopened. A week may start on any day.
    fortnight = _afternoons(asha, fake_clock, tick, 5, 14)
    assert 3 <= fortnight <= 5
    _afternoons(asha, fake_clock, tick, 19, 14)
    month = _afternoons(asha, fake_clock, tick, 40, 28)  # one a week by now
    assert 3 <= month <= 5
    last = rows(
        "SELECT id FROM push_item WHERE user_id = ? AND kind = 'chai' AND state = 'sent'"
        " ORDER BY sent_at DESC LIMIT 1",
        asha.id,
    )[0]["id"]
    assert last in asha.phone.messages[-1]  # the browser has to be able to report it
    opened = asha.client.post("/api/push/opened", json={"push_id": last})
    assert opened.status_code == 204
    assert _afternoons(asha, fake_clock, tick, 68, 5) == 5


@pytest.mark.covers("R22")
def test_opened_is_only_for_your_own(person, make_group, push, tick):
    asha, ravi = person(), person("Ravi")
    group = make_group(asha, members=[ravi])
    push("stage", asha, group=group)
    tick()
    (item,) = pushes("stage")
    ravi.client.post("/api/push/opened", json={"push_id": item["id"]})
    assert pushes("stage")[0]["opened_at"] is None
    assert asha.client.post("/api/push/opened", json={"push_id": item["id"]}).status_code == 204
    assert pushes("stage")[0]["opened_at"]


# --- rule 9 and languages ---------------------------------------------------------------


@pytest.mark.covers("R22")
@pytest.mark.parametrize("lang", ["en", "ur"])
def test_a_variant_returns_only_after_all_others(person, make_group, push, tick, fake_clock, lang):
    asha = person(lang=lang)
    group = make_group(asha)
    vars = {"name": "Ravi", "group": "Family"}
    bank = json.loads((config.ROOT / "content" / "notifications.en.json").read_text("utf-8"))[
        "snap"
    ]
    usable = {v["id"] for v in bank if lang == "en" or v.get("plain")}  # Urdu is in set B
    for day in range(2 * len(usable)):
        fake_clock.set(local("2027-01-04 12:00") + timedelta(days=day))
        push("snap", asha, group=group, **vars)
        tick()
    seen = got(asha, "snap", **vars)
    assert len(seen) == 2 * len(usable)
    assert set(seen[: len(usable)]) == set(seen[len(usable) :]) == usable


@pytest.mark.covers("R22", "R1")
def test_language_follows_the_person(person, make_group, push, tick, fake_clock):
    asha, amma = person(), person("Amma", lang="kn")
    group = make_group(asha, members=[amma])
    vars = {"name": "Ravi", "group": "Family"}
    push("snap", asha, amma, group=group, **vars)
    tick()
    assert which(asha.phone.messages[0], "snap", "en", vars)
    assert which(amma.phone.messages[0], "snap", "kn", vars)
    kannada, english = variants("snap", "kn", vars), variants("snap", "en", vars)
    assert all(kannada[id] != english[id] for id in english)
    assert asha.client.patch("/api/me", json={"lang": "kn"}).status_code == 200
    fake_clock.advance(hours=3)
    push("snap", asha, group=group, **vars)
    tick()
    assert which(asha.phone.messages[1], "snap", "kn", vars)


# --- delivery ---------------------------------------------------------------------------


@pytest.mark.covers("R22", "R13")
def test_a_call_goes_out_without_a_tick(person, make_group, push):
    asha = person()
    group = make_group(asha)
    push("call", asha, group=group)
    asha.phone.wait(1)
    assert len(got(asha, "call", group="Family")) == 1


@pytest.mark.covers("R22")
@pytest.mark.parametrize("status", [404, 410])
def test_a_dead_subscription_is_not_tried_again(
    person, service, make_group, push, tick, fake_clock, status
):
    asha = person()
    group = make_group(asha)
    old, new = asha.phone, service.subscribe(asha)
    old.status = status
    for _ in range(2):
        push("stage", asha, group=group)
        tick()
        fake_clock.advance(hours=2)
    assert len(old.requests) == 1
    assert len(new.messages) == 2


@pytest.mark.covers("R22", "R30")
def test_a_sandbox_sends_nothing(person, make_group, make_world, push, tick, fake_clock):
    world = make_world(offset_s=0)
    guest = person("Guest", quiet=False, world=world)
    group = make_group(guest)
    push("call", guest, group=group)
    push("elder_message", guest, group=group, elder="Ajji")
    fake_clock.set(local("2026-12-24 16:00"))
    tick(world)
    tick()
    guest.phone.wait(1, seconds=1)
    assert guest.phone.requests == []


@pytest.mark.covers("R22")
def test_no_message_text_even_if_a_feature_hands_it_over(person, make_group, push, tick):
    asha = person()
    group = make_group(asha)
    push(
        "snap",
        asha,
        group=group,
        name="Ravi",
        caption="Secret birthday",
        text="Secret reply",
    )
    tick()
    (message,) = asha.phone.messages
    assert "Secret" not in message
    assert not any(word in message.lower() for word in NEVER)


# --- settings ---------------------------------------------------------------------------


@pytest.mark.covers("R22")
def test_everything_is_on_at_first(make_user):
    prefs = make_user("Asha").client.get("/api/push/prefs")
    assert prefs.status_code == 200, f"GET /push/prefs -> {prefs.status_code}"
    assert prefs.json() == dict.fromkeys(KINDS, True) | {"muted_groups": []}


@pytest.mark.covers("R22")
@pytest.mark.parametrize(
    ("switch", "kind"),
    [
        ("snap", "snap"),
        ("call", "call"),
        ("elder", "elder_message"),
        ("elder", "elder_call_me"),
        ("wrapped", "wrapped"),
        ("stage", "stage"),
    ],
)
def test_each_kind_has_its_switch(person, make_group, push, tick, switch, kind):
    asha = person()
    group = make_group(asha)
    vars = {"name": "Ravi", "group": "Family", "elder": "Ajji"}
    prefer(asha, **{switch: False})
    push(kind, asha, group=group, **vars)
    tick()
    asha.phone.wait(1, seconds=0.5)
    assert asha.phone.messages == []
    prefer(asha, **{switch: True})
    push(kind, asha, group=group, **vars)
    tick()
    asha.phone.wait(1)
    assert len(asha.phone.messages) == 1


@pytest.mark.covers("R22")
def test_the_question_comes_on_sunday(person, make_group, tick, fake_clock):
    asha = person(quiet=False)
    prefer(asha, chai=False, spark=False)
    make_group(asha)
    fake_clock.set(local("2026-12-26 11:00"))  # a Saturday
    tick()
    assert got(asha, "question") == []
    fake_clock.set(local("2026-12-27 11:00"))
    tick()
    tick()
    assert len(got(asha, "question")) == 1
    fake_clock.set(local("2027-01-03 12:30"))  # down for more than an hour: dropped
    tick()
    assert len(got(asha, "question")) == 1


@pytest.mark.covers("R22")
def test_subscribing(person, make_group, push, tick, settings, new_client):
    asha = person()
    group = make_group(asha)
    key = asha.client.get("/api/push/key")
    assert key.status_code == 200
    assert config.vapid_public_key(settings.vapid_private_key) in key.text
    assert settings.vapid_private_key not in key.text
    # The same browser subscribing twice still gets one push.
    twice = asha.client.post("/api/push/subscription", json=asha.phone.subscription)
    assert twice.status_code < 300
    push("stage", asha, group=group)
    tick()
    assert len(asha.phone.messages) == 1
    gone = asha.client.request("DELETE", "/api/push/subscription", json=asha.phone.subscription)
    assert gone.status_code < 300
    assert rows("SELECT * FROM push_sub WHERE user_id = ? AND dead_at IS NULL", asha.id) == []
    assert new_client().get("/api/push/prefs").status_code == 401

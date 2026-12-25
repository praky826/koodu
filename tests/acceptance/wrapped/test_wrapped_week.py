"""Weekly wrapped (R14): what goes in, what must not, who may open it and for how long."""

import json

import pytest
from helpers import (
    let_go,
    listening,
    live_settings,
    local,
    needs_live,
    pretend_sarvam,
    pushes,
    react,
    rows,
    run,
    sent_photo,
    stored_files,
)
from koodu import config

SATURDAY = "2026-12-26 20:00"
TITLES = {
    title["text"]
    for title in json.loads((config.ROOT / "content" / "wrapped.en.json").read_text("utf-8"))[
        "titles"
    ]
}


@pytest.fixture
def family(make_user, make_group):
    class Family:
        amma, appa = make_user("Amma"), make_user("Appa")
        ravi, divya = make_user("Ravi"), make_user("Divya")
        group = make_group(amma, members=[appa, ravi, divya])

    return Family


def snap(user, group, caption, **more):
    return sent_photo(user, "snap", group, caption=caption, **more)


def build(fake_clock, tick, when=SATURDAY):
    fake_clock.set(local(when))
    tick()


def wrapped(user, group) -> dict:
    response = user.client.get(f"/api/groups/{group['id']}/wrapped")
    assert response.status_code == 200, f"GET /wrapped -> {response.status_code}"
    return response.json()


def slides(user, group, type) -> list[dict]:
    return [s for s in wrapped(user, group)["slides"] if s["type"] == type]


@pytest.mark.covers("R14")
def test_the_slides_in_order(family, fake_clock, tick):
    dosa = snap(family.amma, family.group, "Dosa")
    snap(family.amma, family.group, "Garden")
    sari = snap(family.appa, family.group, "Sari")
    let_go(fake_clock, tick)
    react(family.appa, dosa, laugh=True, heart=True)
    react(family.ravi, dosa, laugh=True)
    react(family.amma, sari, heart=True)
    assert not family.amma.client.get("/api/groups").json()[0]["wrapped_ready"]
    build(fake_clock, tick, "2026-12-26 19:59")
    early = family.amma.client.get(f"/api/groups/{family.group['id']}/wrapped")
    assert early.status_code == 404
    with listening(family.divya) as divya:
        build(fake_clock, tick)
        assert "wrapped" in divya.types()
    body = wrapped(family.divya, family.group)
    assert body["pinned"] is False
    kinds = [s["type"] for s in body["slides"]]
    assert kinds == ["intro", "laughs", "loved", "person", "person", "plant", "summary"]
    (laughs,), (loved,) = (slides(family.divya, family.group, t) for t in ("laughs", "loved"))
    assert (laughs["photo_id"], laughs["laughs"], laughs["name"]) == (dosa, 2, "Amma")
    assert laughs["caption"] == "Dosa"
    assert (loved["photo_id"], loved["hearts"], loved["name"]) == (sari, 1, "Appa")
    best = {s["name"]: s["photo_id"] for s in slides(family.divya, family.group, "person")}
    assert best == {"Amma": dosa, "Appa": sari}
    assert all(s["title"] in TITLES for s in slides(family.divya, family.group, "person"))
    assert family.amma.client.get("/api/groups").json()[0]["wrapped_ready"] is True
    # Who reacted, and who sent nothing, is nowhere.
    text = json.dumps(body)
    assert not any(x in text for x in ("Ravi", "Divya", family.ravi.id, family.divya.id))


@pytest.mark.covers("R14")
def test_reactions_from_another_group_do_not_count(family, make_user, make_group, fake_clock, tick):
    friend, pal = make_user("Friend"), make_user("Pal")
    friends = make_group(family.amma, "Friends", "friends", members=[friend, pal])
    everywhere = sent_photo(family.amma, caption="Everywhere")  # an instant, in both groups
    let_go(fake_clock, tick)
    quiet = snap(family.amma, family.group, "Quiet one")
    let_go(fake_clock, tick)
    react(friend, everywhere, laugh=True, heart=True)
    react(pal, everywhere, laugh=True)
    react(family.appa, quiet, laugh=True)
    build(fake_clock, tick)
    (laughs,) = slides(family.appa, family.group, "laughs")
    assert (laughs["photo_id"], laughs["laughs"]) == (quiet, 1)
    assert slides(family.appa, family.group, "loved") == []
    (person,) = slides(family.appa, family.group, "person")
    assert person["photo_id"] == quiet
    for slide in wrapped(family.appa, family.group)["slides"]:
        if slide.get("photo_id") == everywhere:
            assert not slide.get("laughs") and not slide.get("hearts")
    (theirs,) = slides(friend, friends, "laughs")
    assert (theirs["photo_id"], theirs["laughs"]) == (everywhere, 2)
    assert "Quiet one" not in json.dumps(wrapped(friend, friends))


@pytest.mark.covers("R14")
def test_ties_go_to_the_earliest(family, fake_clock, tick):
    first = snap(family.amma, family.group, "First")
    fake_clock.advance(60)
    second = snap(family.amma, family.group, "Second")
    let_go(fake_clock, tick)
    react(family.appa, second, laugh=True)
    react(family.appa, first, heart=True)
    react(family.ravi, first)
    build(fake_clock, tick)
    (person,) = slides(family.appa, family.group, "person")
    assert person["photo_id"] == first


@pytest.mark.covers("R14")
def test_most_loved_is_another_photo_than_most_laughs(family, fake_clock, tick):
    both = snap(family.amma, family.group, "Both")
    other = snap(family.ravi, family.group, "Other")
    let_go(fake_clock, tick)
    react(family.appa, both, laugh=True, heart=True)
    react(family.divya, both, laugh=True, heart=True)
    react(family.divya, other, heart=True)
    build(fake_clock, tick)
    assert [s["photo_id"] for s in slides(family.appa, family.group, "laughs")] == [both]
    assert [s["photo_id"] for s in slides(family.appa, family.group, "loved")] == [other]


@pytest.mark.covers("R14")
def test_no_award_without_reactions(family, fake_clock, tick):
    snap(family.amma, family.group, "Nobody reacted")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    kinds = [s["type"] for s in wrapped(family.appa, family.group)["slides"]]
    assert kinds == ["intro", "person", "plant", "summary"]


@pytest.mark.covers("R14", "R10")
def test_photos_that_must_stay_out(make_user, make_group, fake_clock, tick):
    fake_clock.set(local("2026-12-19 12:00"))
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    old = snap(amma, group, "Last week")
    let_go(fake_clock, tick)
    build(fake_clock, tick, "2026-12-19 20:00")
    assert "Last week" in json.dumps(wrapped(appa, group))
    fake_clock.set(local("2026-12-19 20:30"))
    kept = snap(amma, group, "This week")
    secret = snap(amma, group, "Once only", no_reuse=True)
    undone = snap(amma, group, "Oops")
    assert amma.client.delete(f"/api/photos/{undone}").status_code < 300
    let_go(fake_clock, tick)
    react(appa, secret, laugh=True, heart=True)
    react(appa, kept, heart=True)
    build(fake_clock, tick)
    body = wrapped(appa, group)
    text = json.dumps(body)
    assert "This week" in text and kept in text
    for word in ("Last week", "Once only", "Oops", old, secret, undone):
        assert word not in text
    assert [s for s in body["slides"] if s["type"] == "laughs"] == []
    image = f"/api/groups/{group['id']}/wrapped/image"
    assert appa.client.get(f"{image}/{kept}").status_code == 200
    for photo in (secret, undone):
        assert appa.client.get(f"{image}/{photo}").status_code == 404


@pytest.mark.covers("R14", "R9")
def test_replies_change_nothing(family, fake_clock, tick):
    first = snap(family.amma, family.group, "First")
    fake_clock.advance(60)
    second = snap(family.amma, family.group, "Second")
    let_go(fake_clock, tick)
    for person in (family.appa, family.ravi):
        react(person, second)
        path = f"/api/photos/{second}/reply"
        assert person.client.post(path, json={"text": "Private word"}).status_code == 204
    build(fake_clock, tick)
    (person,) = slides(family.appa, family.group, "person")
    assert person["photo_id"] == first
    assert "Private word" not in json.dumps(rows("SELECT * FROM wrapped"))


@pytest.mark.covers("R14")
def test_only_that_weeks_members(family, make_user, make_group, fake_clock, tick):
    dosa = snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    late, stranger = make_user("Late"), make_user("Stranger")
    link = family.amma.client.post(f"/api/groups/{family.group['id']}/invites").json()["url"]
    joined = late.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept")
    assert joined.status_code == 200
    base = f"/api/groups/{family.group['id']}/wrapped"
    image = family.divya.client.get(f"{base}/image/{dosa}")
    assert image.status_code == 200 and image.headers["content-type"] == "image/webp"
    for person in (late, stranger):
        assert person.client.get(base).status_code == 404
        assert person.client.get(f"{base}/image/{dosa}").status_code == 404
        assert person.client.get(f"{base}/audio/1?lang=en").status_code == 404
        assert person.client.post(f"{base}/pin").status_code == 404
    # A photo of another group is no way in either.
    other = make_group(family.amma, "Friends", "friends")
    elsewhere = snap(family.amma, other, "Elsewhere")
    assert family.divya.client.get(f"{base}/image/{elsewhere}").status_code == 404


@pytest.mark.covers("R14")
def test_building_twice_changes_nothing(family, fake_clock, tick):
    dosa = snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    before, queued = wrapped(family.appa, family.group), pushes("wrapped")
    assert {item["user_id"] for item in queued} == {
        u.id for u in (family.amma, family.appa, family.ravi, family.divya)
    }
    react(family.appa, dosa, laugh=True)
    run("DELETE FROM job WHERE key LIKE 'wrap:%'")
    for _ in range(2):
        fake_clock.advance(minutes=1)
        tick()
    assert wrapped(family.appa, family.group) == before
    assert len(pushes("wrapped")) == len(queued) == 4


@pytest.mark.covers("R14", "R22")
def test_a_late_start_still_builds(family, fake_clock, tick):
    dosa = snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    fake_clock.set(local("2026-12-26 20:30"))
    snap(family.amma, family.group, "Next week already")  # sent before the late build
    build(fake_clock, tick, "2026-12-26 22:15")
    text = json.dumps(wrapped(family.appa, family.group))
    assert dosa in text and "Next week already" not in text
    build(fake_clock, tick, "2026-12-27 09:00")
    assert len(pushes("wrapped")) == 4


@pytest.mark.covers("R14")
def test_days_late_still_builds(family, fake_clock, tick):
    snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick, "2026-12-28 10:00")
    assert "Dosa" in json.dumps(wrapped(family.appa, family.group))


@pytest.mark.covers("R14", "R11")
def test_a_week_without_photos_is_only_the_plant(family, fake_clock, tick):
    task = family.amma.client.post(f"/api/groups/{family.group['id']}/tasks/0/done")
    assert task.status_code == 200
    build(fake_clock, tick)
    body = wrapped(family.appa, family.group)
    kinds = {s["type"] for s in body["slides"]}
    assert "plant" in kinds and kinds <= {"intro", "plant", "summary"}
    (plant,) = [s for s in body["slides"] if s["type"] == "plant"]
    assert (plant["from_stage"], plant["to_stage"]) == (0, 1)
    assert "Amma" not in json.dumps(body)
    build(fake_clock, tick, "2026-12-27 09:00")
    assert pushes("wrapped") == []


@pytest.mark.covers("R14")
def test_eight_oclock_is_the_groups_time(family, fake_clock, tick):
    run("UPDATE grp SET tz = 'America/New_York' WHERE id = ?", family.group["id"])
    snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    path = f"/api/groups/{family.group['id']}/wrapped"
    assert family.amma.client.get(path).status_code == 404
    fake_clock.set(local(SATURDAY, "America/New_York"))
    tick()
    assert wrapped(family.amma, family.group)


@pytest.mark.covers("R14")
def test_sending_it_to_the_group(family, fake_clock, tick):
    snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    queued = len(pushes("wrapped"))
    path = f"/api/groups/{family.group['id']}/wrapped/pin"
    assert family.appa.client.post(path).status_code == 204
    assert family.appa.client.post(path).status_code == 204
    assert wrapped(family.divya, family.group)["pinned"] is True
    assert len(pushes("wrapped")) == queued


@pytest.mark.covers("R14")
def test_playable_for_seven_days(family, settings, fake_clock, tick):
    dosa = snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    base = f"/api/groups/{family.group['id']}/wrapped"
    # The photo itself has expired by now, its place in wrapped has not.
    fake_clock.set(local("2027-01-02 19:50"))
    tick()
    assert family.appa.client.get(f"{base}/image/{dosa}").status_code == 200
    for day in range(3, 7):
        build(fake_clock, tick, f"2027-01-0{day} 03:00")
    assert family.appa.client.get(f"{base}/image/{dosa}").status_code == 404
    assert "Dosa" not in json.dumps(rows("SELECT * FROM wrapped"))
    assert stored_files(settings) == set()


@pytest.mark.covers("R14", "R30")
def test_a_sandbox_builds_on_its_own_saturday(make_user, make_group, make_world, fake_clock, tick):
    world = make_world(offset_s=0)
    guest, sample = make_user("Guest", world=world), make_user("Sample", world=world)
    group = make_group(guest, members=[sample])
    snap(sample, group, "Dosa")
    let_go(fake_clock, tick, world)
    ahead = int((local(SATURDAY) - fake_clock.now()).total_seconds())
    run("UPDATE world SET offset_s = ? WHERE id = ?", ahead, world)
    tick(world)
    assert "Dosa" in json.dumps(wrapped(guest, group))


@pytest.mark.covers("R14", "R26")
def test_without_sarvam_there_is_no_audio(family, fake_clock, tick):
    snap(family.amma, family.group, "Dosa")
    let_go(fake_clock, tick)
    build(fake_clock, tick)
    assert wrapped(family.amma, family.group)
    path = f"/api/groups/{family.group['id']}/wrapped/audio/1?lang=en"
    assert family.amma.client.get(path).status_code == 404


class TestWithSarvam:
    @pytest.fixture
    def settings(self, tmp_path, monkeypatch):
        return live_settings(monkeypatch, tmp_path / "data")

    @pytest.mark.covers("R14")
    def test_audio_is_made_once_per_language_on_the_first_tap(self, family, fake_clock, tick):
        needs_live(family.amma.client)
        with pretend_sarvam() as sarvam:
            snap(family.amma, family.group, "Dosa")
            let_go(fake_clock, tick)
            build(fake_clock, tick)
            path = f"/api/groups/{family.group['id']}/wrapped/audio"
            assert wrapped(family.amma, family.group)
            assert sarvam.at("/text-to-speech") == []  # not before somebody taps

            def tap(user, lang, n=1):
                response = user.client.get(f"{path}/{n}?lang={lang}")
                assert response.status_code == 200, response.text
                assert response.headers["content-type"].startswith("audio/")
                assert response.content
                return len(sarvam.at("/text-to-speech"))

            first = tap(family.amma, "en")
            assert first >= 1
            assert tap(family.amma, "en") == tap(family.appa, "en") == first
            assert tap(family.appa, "kn") > first
            assert family.amma.client.get(f"{path}/99?lang=en").status_code == 404

    @pytest.mark.covers("R14")
    def test_a_long_title_is_not_used(self, family, fake_clock, tick):
        needs_live(family.amma.client)
        with pretend_sarvam() as sarvam:
            sarvam.text = "A title with far too many words in it"
            snap(family.amma, family.group, "Dosa")
            let_go(fake_clock, tick)
            build(fake_clock, tick)
            (person,) = slides(family.appa, family.group, "person")
            assert 1 <= len(person["title"].split()) <= 4

    @pytest.mark.covers("R14", "R25")
    def test_sarvam_down_still_builds(self, family, fake_clock, tick):
        needs_live(family.amma.client)
        with pretend_sarvam() as sarvam:
            sarvam.fail = 402
            snap(family.amma, family.group, "Dosa")
            let_go(fake_clock, tick)
            build(fake_clock, tick)
            (person,) = slides(family.appa, family.group, "person")
            assert person["title"] in TITLES
            path = f"/api/groups/{family.group['id']}/wrapped/audio/1?lang=en"
            assert family.appa.client.get(path).status_code == 404

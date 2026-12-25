"""Opening once, reacting, replying, expiry and what the sender may see (R8, R9, R10)."""

import json
import threading

import pytest
from helpers import let_go, listening, react, rows, sent_photo, without_time
from koodu import clock, db, limits

OPENED = {"image_url", "caption", "caption_lang", "from", "group_name", "until"}


@pytest.fixture
def snap(make_user, make_group, fake_clock, tick):
    """Amma sent a captioned snap to Appa and Ravi; a stranger is in no group of hers."""

    class Snap:
        amma, appa, ravi = make_user("Amma"), make_user("Appa"), make_user("Ravi")
        stranger = make_user("Stranger")
        group = make_group(amma, members=[appa, ravi])

        def send(self, kind="snap", **more):
            self.id = sent_photo(
                self.amma, kind, self.group if kind == "snap" else None, caption="Chai", **more
            )
            let_go(fake_clock, tick)
            return self.id

        def open(self, who):
            return who.client.post(f"/api/photos/{self.id}/open")

        def items(self, who):
            response = who.client.get(f"/api/groups/{self.group['id']}/snaps")
            assert response.status_code == 200
            return response.json()["items"]

    return Snap()


@pytest.mark.covers("R8")
def test_open_shows_the_picture_and_who_sent_it(snap):
    snap.send()
    assert snap.appa.client.get(f"/api/photos/{snap.id}/image").status_code == 404  # not open yet
    body = snap.open(snap.appa).json()
    assert set(body) == OPENED
    assert (body["caption"], body["caption_lang"]) == ("Chai", "en")
    assert body["from"] == {"id": snap.amma.id, "name": "Amma"}
    assert body["group_name"] == "Family"
    image = snap.appa.client.get(body["image_url"])
    assert image.status_code == 200 and image.headers["content-type"] == "image/webp"
    assert image.headers["cache-control"] == "no-store"
    assert snap.appa.client.get(f"/api/photos/{snap.id}/image").content == image.content


@pytest.mark.covers("R24")
def test_a_caption_carries_the_senders_language(make_user, make_group, fake_clock, tick):
    amma, appa = make_user("Amma", lang="kn"), make_user("Appa")
    make_group(amma, members=[appa])
    photo = sent_photo(amma, caption="ಚಹಾ")
    let_go(fake_clock, tick)
    body = appa.client.post(f"/api/photos/{photo}/open").json()
    assert (body["caption"], body["caption_lang"]) == ("ಚಹಾ", "kn")


@pytest.mark.covers("R8")
def test_closing_ends_it(snap):
    snap.send()
    assert snap.open(snap.appa).status_code == 200
    for _ in range(2):  # repeatable
        assert snap.appa.client.post(f"/api/photos/{snap.id}/close").status_code == 204
    again = snap.open(snap.appa)
    assert again.status_code == 410 and again.json()["error"]["code"] == "gone"
    assert snap.appa.client.get(f"/api/photos/{snap.id}/image").status_code in (404, 410)
    assert snap.items(snap.appa) == []
    assert snap.open(snap.ravi).status_code == 200  # his own look is still there


@pytest.mark.covers("R8")
def test_a_reload_works_for_two_minutes_from_the_first_open(snap, fake_clock):
    snap.send()
    until = snap.open(snap.appa).json()["until"]
    assert (clock.parse(until) - clock.now()).total_seconds() == pytest.approx(120, abs=1)
    fake_clock.advance(100)
    again = snap.open(snap.appa)
    assert again.status_code == 200 and again.json()["until"] == until  # not longer
    assert snap.appa.client.get(f"/api/photos/{snap.id}/image").status_code == 200
    fake_clock.advance(21)
    assert snap.open(snap.appa).status_code == 410
    assert snap.appa.client.get(f"/api/photos/{snap.id}/image").status_code in (404, 410)
    assert snap.items(snap.appa) == []


@pytest.mark.covers("R8")
def test_two_opens_at_the_same_moment_count_as_one(snap):
    snap.send()
    answers = []
    threads = [
        threading.Thread(target=lambda: answers.append(snap.open(snap.appa))) for _ in range(5)
    ]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    assert [a.status_code for a in answers] == [200] * 5
    assert len({a.json()["until"] for a in answers}) == 1
    assert snap.appa.client.post(f"/api/photos/{snap.id}/close").status_code == 204
    assert snap.open(snap.appa).status_code == 410


@pytest.mark.covers("R8")
@pytest.mark.parametrize("kind", ["snap", "instant"])
def test_the_sender_and_strangers_get_404(snap, kind):
    snap.send(kind)
    assert snap.open(snap.appa).status_code == 200
    for person in (snap.amma, snap.stranger):
        path = f"/api/photos/{snap.id}"
        assert snap.open(person).status_code == 404
        assert person.client.get(f"{path}/image").status_code == 404
        reaction = person.client.put(f"{path}/reactions", json={"laugh": True, "heart": True})
        assert reaction.status_code == 404
        assert person.client.post(f"{path}/reply", json={"text": "hi"}).status_code == 404


@pytest.mark.covers("R9")
def test_the_sender_sees_totals_only(snap):
    snap.send()
    react(snap.appa, snap.id, laugh=True, heart=True)
    react(snap.ravi, snap.id, laugh=True)
    (card,) = snap.items(snap.amma)
    assert set(card) == {"id", "kind", "sent_at", "laughs", "hearts"}
    assert (card["id"], card["kind"], card["laughs"], card["hearts"]) == (snap.id, "sent", 2, 1)
    path = f"/api/photos/{snap.id}/reactions"
    changed = snap.appa.client.put(path, json={"laugh": False, "heart": True})
    assert changed.status_code == 204
    (card,) = snap.items(snap.amma)
    assert (card["laughs"], card["hearts"]) == (1, 1)


@pytest.mark.covers("R9")
def test_nobody_can_tell_who_opened_or_reacted(snap):
    snap.send()

    def seen(person):
        bodies = [
            person.client.get(path)
            for path in (
                f"/api/groups/{snap.group['id']}/snaps",
                f"/api/groups/{snap.group['id']}",
                "/api/groups",
                "/api/photos/pile",
                "/api/inbox",
            )
        ]
        assert all(b.status_code == 200 for b in bodies)
        sync = without_time(person.client.get("/api/sync").json())
        return [b.json() for b in bodies] + [sync]

    senders, others = seen(snap.amma), seen(snap.ravi)
    with listening(snap.amma) as sender, listening(snap.ravi) as other:
        assert snap.open(snap.appa).status_code == 200
        assert (seen(snap.amma), seen(snap.ravi)) == (senders, others)  # opening shows nowhere
        react(snap.appa, snap.id, laugh=True)
        assert snap.appa.client.post(f"/api/photos/{snap.id}/close").status_code == 204
        assert other.types() == set()
        assert "inbox" not in sender.types()
    assert seen(snap.ravi) == others
    after = seen(snap.amma)
    assert after[0]["items"][0].pop("laughs") == 1
    assert senders[0]["items"][0].pop("laughs") == 0
    assert after == senders  # only the total moved
    assert "Appa" not in json.dumps(after[0]) and snap.appa.id not in json.dumps(after[0])
    assert rows("SELECT DISTINCT kind FROM event WHERE kind != 'stage'") == [{"kind": "photo"}]


@pytest.mark.covers("R8", "R9")
def test_reacting_and_replying_need_it_open(snap):
    snap.send()
    path = f"/api/photos/{snap.id}"

    def tries():
        return [
            snap.appa.client.put(f"{path}/reactions", json={"laugh": True, "heart": False}),
            snap.appa.client.post(f"{path}/reply", json={"text": "Nice"}),
        ]

    assert all(r.status_code in (404, 409, 410) for r in tries())
    assert snap.open(snap.appa).status_code == 200
    assert [r.status_code for r in tries()] == [204, 204]
    assert snap.appa.client.post(f"{path}/close").status_code == 204
    assert all(r.status_code in (404, 410) for r in tries())
    assert len(rows("SELECT * FROM reply")) == 1


@pytest.mark.covers("R9")
@pytest.mark.parametrize("kind", ["snap", "instant"])
def test_a_reply_reaches_only_the_sender(snap, kind):
    snap.send(kind)
    before = len(rows("SELECT * FROM push_item"))
    assert snap.open(snap.appa).status_code == 200
    with listening(snap.amma) as sender, listening(snap.ravi) as other:
        reply = snap.appa.client.post(f"/api/photos/{snap.id}/reply", json={"text": "Save me some"})
        assert reply.status_code == 204
        assert "inbox" in sender.types() and other.types() == set()
    assert snap.amma.client.get("/api/sync").json()["inbox"] == 1
    (item,) = snap.amma.client.get("/api/inbox").json()
    assert set(item) - {"group_name"} == {"id", "from", "text", "lang", "on", "at"}
    assert item["from"] == {"id": snap.appa.id, "name": "Appa"}
    assert (item["text"], item["lang"], item["on"]) == ("Save me some", "en", kind)
    for person in (snap.appa, snap.ravi, snap.stranger):
        assert person.client.get("/api/inbox").json() == []
    assert len(rows("SELECT * FROM push_item")) == before  # never a push
    assert snap.amma.client.post("/api/inbox/read").status_code < 300
    assert snap.amma.client.get("/api/sync").json()["inbox"] == 0
    assert len(snap.amma.client.get("/api/inbox").json()) == 1


@pytest.mark.covers("R9")
def test_a_reply_is_1_to_200_characters(snap):
    snap.send()
    assert snap.open(snap.appa).status_code == 200
    path = f"/api/photos/{snap.id}/reply"
    codes = [
        snap.appa.client.post(path, json={"text": text}).status_code
        for text in ("", "x" * 201, "x" * 200)
    ]
    assert codes == [400, 400, 204]


@pytest.mark.covers("R9")
def test_thirty_replies_a_minute(snap, fake_clock):
    snap.send()
    assert snap.open(snap.appa).status_code == 200
    with db.write() as conn:
        for _ in range(29):
            limits.take(conn, "reply", snap.appa.id)
    path = f"/api/photos/{snap.id}/reply"
    assert snap.appa.client.post(path, json={"text": "one"}).status_code == 204
    refused = snap.appa.client.post(path, json={"text": "two"})
    assert refused.status_code == 429 and refused.json()["error"]["code"] == "slow_down"
    fake_clock.advance(60)
    assert snap.appa.client.post(path, json={"text": "three"}).status_code == 204


@pytest.mark.covers("R9", "R27")
def test_a_blocked_persons_reply_is_hidden(snap, seed):
    snap.send()
    assert snap.open(snap.appa).status_code == 200
    path = f"/api/photos/{snap.id}/reply"
    assert snap.appa.client.post(path, json={"text": "hi"}).status_code == 204
    assert len(snap.amma.client.get("/api/inbox").json()) == 1
    seed("block", user_id=snap.amma.id, blocked_id=snap.appa.id)
    assert snap.amma.client.get("/api/inbox").json() == []


@pytest.mark.covers("R6", "R7")
@pytest.mark.parametrize(("kind", "hours"), [("instant", 24), ("snap", 7 * 24)])
def test_unopened_photos_expire(snap, fake_clock, tick, kind, hours):
    snap.send(kind)

    def waiting():
        if kind == "snap":
            return len(snap.items(snap.appa))
        assert snap.appa.client.get("/api/sync").json()["pile"] == len(
            snap.appa.client.get("/api/photos/pile").json()
        )
        return len(snap.appa.client.get("/api/photos/pile").json())

    fake_clock.advance(hours=hours, minutes=-2)
    tick()
    assert waiting() == 1
    fake_clock.advance(minutes=4)
    tick()
    assert waiting() == 0
    assert snap.open(snap.appa).status_code in (404, 410)


@pytest.mark.covers("R10")
def test_files_wait_for_that_weeks_wrapped_then_go(snap, fake_clock, tick, settings):
    used, unused = snap.send("instant"), snap.send("instant")
    files = {
        r["id"]: settings.data / r["file"]
        for r in rows("SELECT id, file FROM photo WHERE id IN (?, ?)", used, unused)
    }
    assert all(path.is_file() for path in files.values())
    fake_clock.set(clock.parse("2026-12-25T03:05:00+05:30"))  # expired, week not over
    tick()
    assert all(path.is_file() for path in files.values())

    # That week's wrapped, written here because T10 comes later. The Saturday that names
    # the week is stored for both ends of it, so either reading of week_start works.
    slides = json.dumps([{"type": "person", "photo_id": used}])
    with db.write() as conn:
        for saturday in ("2026-12-19", "2026-12-26"):
            conn.execute(
                "INSERT OR REPLACE INTO wrapped(group_id, week_start, slides_json, built_at)"
                " VALUES (?, ?, ?, ?)",
                (snap.group["id"], saturday, slides, "2026-12-26T14:30:00.000000Z"),
            )
    fake_clock.set(clock.parse("2026-12-27T03:05:00+05:30"))
    tick()
    assert files[used].is_file() and not files[unused].exists()


@pytest.mark.covers("R20")
def test_the_grandparents_words_show_in_the_snaps_list(snap, seed):
    seed("elder", id="e1", group_id=snap.group["id"], name="Ajji", consent="yes")
    at = clock.iso(clock.now())
    note = {"group_id": snap.group["id"], "elder_id": "e1", "text": "Eat well", "lang": "kn"}
    seed("elder_note", id="n1", created_at=at, **note)
    seed("elder_note", id="n2", created_at=at, via_user=snap.appa.id, **note)
    found = {item["id"]: item for item in snap.items(snap.ravi)}
    plain = {
        "id": "n1",
        "kind": "elder",
        "elder_name": "Ajji",
        "text": "Eat well",
        "lang": "kn",
        "sent_at": found["n1"]["sent_at"],
    }
    assert {k: v for k, v in found["n1"].items() if v is not None} == plain
    assert found["n2"]["via"] == "Appa"

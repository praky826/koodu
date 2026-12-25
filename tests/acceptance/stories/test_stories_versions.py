"""Stories: one question, one version each, and nothing that gives it away (R15, R16, R17)."""

import json

import pytest
from helpers import listening, pushes, rows
from koodu import config, db, limits

CARD = {"id", "from", "locked", "text", "lang", "loved", "is_new"}


@pytest.fixture
def family(make_user, make_group, seed):
    """Amma keeps Appa closest, Ravi close, and never moved Divya, who is wider."""

    class Family:
        amma, appa = make_user("Amma"), make_user("Appa")
        ravi, divya = make_user("Ravi"), make_user("Divya")
        group = make_group(amma, members=[appa, ravi, divya])

        def sort(self, person, level):
            body = {"person_id": person.id, "level": level}
            response = self.amma.client.put("/api/stories/circles", json=body)
            assert response.status_code < 300, f"PUT /stories/circles -> {response.status_code}"

    seed("circle", owner_id=Family.amma.id, person_id=Family.appa.id, level="closest")
    seed("circle", owner_id=Family.amma.id, person_id=Family.ravi.id, level="close")
    return Family()


def week(user):
    response = user.client.get("/api/stories/week")
    assert response.status_code == 200, f"GET /stories/week -> {response.status_code}"
    return response.json()


def tell(user, text="My story", **more):
    response = user.client.post("/api/stories", json={"text": text, **more})
    assert response.status_code == 200, f"POST /stories -> {response.status_code}"
    return response.json()


def card_from(user, author):
    (card,) = [c for c in week(user)["received"] if c["from"]["id"] == author.id]
    return card


def questions():
    path = config.ROOT / "content" / "questions.en.json"
    return [q["id"] for q in json.loads(path.read_text("utf-8"))["questions"]]


@pytest.mark.covers("R16")
def test_one_question_a_week_for_everyone_in_order(make_user, fake_clock):
    amma, neil = make_user("Amma"), make_user("Neil", tz="America/New_York")
    asked = []
    for _ in range(4):
        body = week(amma)
        assert body["answered"] is False and body["received"] == []
        assert week(neil)["question_id"] == body["question_id"]
        asked.append(questions().index(body["question_id"]))
        fake_clock.advance(days=7)
    assert asked == [(asked[0] + n) % len(questions()) for n in range(4)]


@pytest.mark.covers("R15")
def test_circles_are_yours_and_start_wider(make_user, make_group):
    amma, appa, stranger = make_user("Amma"), make_user("Appa"), make_user("Stranger")
    make_group(amma, "One", members=[appa])
    make_group(amma, "Two", members=[appa])
    circles = amma.client.get("/api/stories/circles")
    assert circles.status_code == 200, f"GET /stories/circles -> {circles.status_code}"
    assert circles.json() == [{"person_id": appa.id, "name": "Appa", "level": "wider"}]

    def put(person_id, level):
        body = {"person_id": person_id, "level": level}
        return amma.client.put("/api/stories/circles", json=body).status_code

    assert put(appa.id, "closest") < 300
    assert amma.client.get("/api/stories/circles").json()[0]["level"] == "closest"
    theirs = appa.client.get("/api/stories/circles").json()
    assert theirs == [{"person_id": amma.id, "name": "Amma", "level": "wider"}]
    assert put(stranger.id, "close") == 404
    assert put(appa.id, "best") == 400
    assert stranger.client.get("/api/stories/circles").json() == []


@pytest.mark.covers("R15", "R16")
@pytest.mark.parametrize(
    ("closer_to", "closer"), [("closest", {"Appa"}), ("close", {"Appa", "Ravi"}), (None, set())]
)
def test_the_author_sees_who_gets_which_before_posting(family, closer_to, closer):
    body = {"closer_to": closer_to} if closer_to else {}
    response = family.amma.client.post("/api/stories/preview", json=body)
    assert response.status_code == 200, f"POST /stories/preview -> {response.status_code}"
    assert set(response.json()["closer"]) == closer
    assert set(response.json()["everyone"]) == {"Appa", "Ravi", "Divya"} - closer
    assert rows("SELECT * FROM story") == []


@pytest.mark.covers("R16")
@pytest.mark.parametrize(
    ("closer_to", "got_closer"), [("closest", {"Appa"}), ("close", {"Appa", "Ravi"})]
)
def test_each_viewer_gets_exactly_one_version(family, closer_to, got_closer):
    tell(family.amma, "For everyone", closer_text="For few", closer_to=closer_to)
    for name, person in (("Appa", family.appa), ("Ravi", family.ravi), ("Divya", family.divya)):
        tell(person)
        card = card_from(person, family.amma)
        assert card["text"] == ("For few" if name in got_closer else "For everyone"), name
    delivered = rows("SELECT viewer_id FROM story_delivery WHERE author_id = ?", family.amma.id)
    assert len(delivered) == 3


@pytest.mark.covers("R16")
def test_nothing_reveals_a_level_or_a_second_version(family):
    tell(family.amma, "For everyone", closer_text="For few", closer_to="closest")
    seen = []
    for person in (family.appa, family.divya):  # closest and wider
        locked = card_from(person, family.amma)
        first = tell(person)
        again = week(person)
        seen.append((person, locked, first, again))
    for bodies in zip(*[s[1:] for s in seen], strict=True):
        shapes = []
        for body in bodies:
            cards = [body] if "locked" in body else body["received"]
            assert [c["from"]["id"] for c in cards].count(family.amma.id) == 1
            card = next(c for c in cards if c["from"]["id"] == family.amma.id)
            assert set(card) <= CARD
            assert len(card["id"]) == 32
            shapes.append({k: type(v).__name__ for k, v in card.items()} | {"id": len(card["id"])})
        assert shapes[0] == shapes[1]
    text = json.dumps([s[1:] for s in seen]).lower()
    assert not any(word in text for word in ("closest", "closer", "wider", "scope", "level"))
    # Values that do not depend on the person are the same for both.
    cards = [card_from(p, family.amma) for p in (family.appa, family.divya)]
    for field in ("locked", "lang", "loved", "from"):
        assert cards[0][field] == cards[1][field]
    # The other version's id is as good as unknown.
    other = cards[1]["id"]
    assert other != cards[0]["id"]
    love = family.appa.client.put(f"/api/stories/{other}/love", json={"on": True})
    reply = family.appa.client.post(f"/api/stories/{other}/reply", json={"text": "hm"})
    assert (love.status_code, reply.status_code) == (404, 404)


@pytest.mark.covers("R17")
def test_text_is_not_sent_until_you_answer(family):
    tell(family.amma, "Secret garden")
    before = family.appa.client.get("/api/stories/week")
    assert before.status_code == 200 and "Secret garden" not in before.text
    card = card_from(family.appa, family.amma)
    assert card["locked"] is True and not card.get("text")
    assert card["from"] == {"id": family.amma.id, "name": "Amma"}
    for method, path, body in (
        ("PUT", "love", {"on": True}),
        ("POST", "reply", {"text": "Lovely"}),
    ):
        path = f"/api/stories/{card['id']}/{path}"
        assert family.appa.client.request(method, path, json=body).status_code >= 400
    answer = tell(family.appa)
    assert answer["answered"] is True and answer == week(family.appa) | {
        "received": answer["received"]
    }
    card = card_from(family.appa, family.amma)
    assert (card["locked"], card["text"], card["lang"]) == (False, "Secret garden", "en")
    assert week(family.divya)["answered"] is False  # only his own opened


@pytest.mark.covers("R17")
def test_a_new_week_locks_again(family, fake_clock):
    tell(family.appa)
    fake_clock.advance(days=7)
    tell(family.amma, "Second week")
    assert card_from(family.appa, family.amma)["locked"] is True


@pytest.mark.covers("R16")
def test_moving_someone_counts_from_the_next_story(family, fake_clock):
    tell(family.amma, "For everyone", closer_text="For few", closer_to="closest")
    tell(family.appa)
    family.sort(family.appa, "wider")
    assert card_from(family.appa, family.amma)["text"] == "For few"
    fake_clock.advance(days=7)
    tell(family.amma, "For everyone again", closer_text="For few again", closer_to="closest")
    tell(family.appa)
    assert card_from(family.appa, family.amma)["text"] == "For everyone again"


@pytest.mark.covers("R16")
def test_who_receives_is_fixed_when_it_is_posted(family, make_user):
    tell(family.amma, "Before")
    late = make_user("Late")
    link = family.amma.client.post(f"/api/groups/{family.group['id']}/invites").json()["url"]
    joined = late.client.post(f"/api/invites/{link.rsplit('/', 1)[1]}/accept")
    assert joined.status_code == 200
    assert week(late)["received"] == []


@pytest.mark.covers("R15", "R16")
def test_only_people_who_share_a_group_receive(family, make_user, make_group):
    stranger = make_user("Stranger")
    make_group(stranger, "Elsewhere")
    tell(family.amma, "Ours")
    tell(stranger)
    assert week(stranger)["received"] == []
    assert week(family.appa)["received"] and week(family.amma)["received"] == []


@pytest.mark.covers("R17")
def test_love_and_reply_reach_only_the_author(family):
    tell(family.amma, "Hello")
    for person in (family.appa, family.divya):
        tell(person)
    card = card_from(family.appa, family.amma)
    others = week(family.divya)
    path = f"/api/stories/{card['id']}"
    with listening(family.divya) as heard:
        assert family.appa.client.put(f"{path}/love", json={"on": True}).status_code < 300
        reply = family.appa.client.post(f"{path}/reply", json={"text": "Tell me more"})
        assert reply.status_code < 300
        assert heard.types() == set()
    assert card_from(family.appa, family.amma)["loved"] is True

    def settled(body):
        return [{k: v for k, v in c.items() if k != "is_new"} for c in body["received"]]

    assert settled(week(family.divya)) == settled(others)
    (item,) = family.amma.client.get("/api/inbox").json()
    assert (item["on"], item["text"], item["from"]["name"]) == ("story", "Tell me more", "Appa")
    assert family.divya.client.get("/api/inbox").json() == []
    assert rows("SELECT * FROM event") == []
    assert pushes("snap", "call", "elder_message", "stage") == []
    assert family.appa.client.put(f"{path}/love", json={"on": False}).status_code < 300
    assert card_from(family.appa, family.amma)["loved"] is False


@pytest.mark.covers("R17")
def test_replies_share_the_thirty_a_minute(family, fake_clock):
    tell(family.amma)
    tell(family.appa)
    path = f"/api/stories/{card_from(family.appa, family.amma)['id']}/reply"
    with db.write() as conn:
        for _ in range(29):
            limits.take(conn, "reply", family.appa.id)
    assert family.appa.client.post(path, json={"text": "one"}).status_code < 300
    assert family.appa.client.post(path, json={"text": "two"}).status_code == 429
    fake_clock.advance(60)
    assert family.appa.client.post(path, json={"text": "three"}).status_code < 300


@pytest.mark.covers("R15", "R27")
@pytest.mark.parametrize("who_blocks", ["author", "viewer"])
def test_blocked_people_receive_nothing(family, seed, who_blocks):
    pair = (family.amma.id, family.appa.id)
    first, second = pair if who_blocks == "author" else pair[::-1]
    tell(family.appa)
    tell(family.divya)
    seed("block", user_id=first, blocked_id=second)
    circles = family.amma.client.get("/api/stories/circles").json()
    assert family.appa.id not in {c["person_id"] for c in circles}
    preview = family.amma.client.post("/api/stories/preview", json={"closer_to": "closest"})
    assert preview.status_code == 200 and "Appa" not in preview.text
    answer = tell(family.amma, "Not for him", closer_text="Nor this", closer_to="closest")
    assert "Appa" not in json.dumps(answer)  # his earlier story is hidden from her too
    assert "Amma" not in family.appa.client.get("/api/stories/week").text
    assert card_from(family.divya, family.amma)["text"] == "Not for him"


@pytest.mark.covers("R16")
def test_bad_stories_are_refused(family):
    client = family.amma.client
    assert client.post("/api/stories", json={"text": "  "}).status_code == 400
    body = {"text": "x", "closer_text": "y", "closer_to": "wider"}
    assert client.post("/api/stories", json=body).status_code == 400
    assert rows("SELECT * FROM story") == []


@pytest.mark.covers("R16", "R30")
def test_a_sandbox_is_in_its_own_week(make_user, make_world):
    outside = make_user("Outside")
    inside = make_user("Inside", world=make_world(offset_s=7 * 86400))
    here, ahead = (questions().index(week(u)["question_id"]) for u in (outside, inside))
    assert ahead == (here + 1) % len(questions())

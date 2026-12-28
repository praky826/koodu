"""Rohit's version: today's quest and the courtyard timeline."""

from koodu import clock, db
from koodu.ai import make


def _seed_memory(group, author, visibility, title):
    with db.write() as conn:
        conn.execute(
            "INSERT INTO memory(id, client_id, author_id, group_id, title, visibility, created_at)"
            " VALUES (?, ?, ?, ?, ?, ?, ?)",
            (title, title, author.id, group["id"], title, visibility, clock.iso(clock.now())),
        )


def test_one_quest_a_day_for_the_whole_group(make_user, make_group, fake_clock):
    amma, appa = make_user("Amma"), make_user("Appa")
    url = f"/api/groups/{make_group(amma, members=[appa])['id']}/quest"
    first = amma.client.get(url).json()
    assert first["state"] == "open" and first["source"] == "fake" and len(first["ideas"]) == 2
    assert appa.client.get(url).json()["id"] == first["id"]
    fake_clock.advance(days=1)
    second = amma.client.get(url).json()
    assert second["id"] != first["id"] and second["title"] != first["title"]


def test_skip_then_done_and_only_my_own_state(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    url = f"/api/groups/{group['id']}/quest"
    before = amma.client.get("/api/tulsi").json()[0]["pots"][0]["g"]
    assert amma.client.post(f"{url}/skip").json()["state"] == "skipped"
    assert amma.client.get("/api/tulsi").json()[0]["pots"][0]["g"] == before
    assert amma.client.post(f"{url}/undo-skip").json()["state"] == "open"
    assert amma.client.post(f"{url}/done").json()["state"] == "done"
    assert amma.client.post(f"{url}/skip").json()["state"] == "done"
    grown = amma.client.get("/api/tulsi").json()[0]["pots"][0]["g"]
    assert grown > before
    amma.client.post(f"{url}/done")
    assert amma.client.get("/api/tulsi").json()[0]["pots"][0]["g"] == grown
    # In a pair, "someone did it" would name them.
    theirs = appa.client.get(url).json()
    assert theirs["state"] == "open" and theirs["group_did"] is False
    kinds = {
        i["kind"] for i in appa.client.get(f"/api/groups/{group['id']}/journal").json()["items"]
    }
    assert "quest" not in kinds


def test_strangers_get_404(make_user, make_group):
    amma, stranger = make_user("Amma"), make_user("Stranger")
    base = f"/api/groups/{make_group(amma)['id']}"
    quest = amma.client.get(f"{base}/quest").json()
    for path in ("quest", "journal", "about"):
        assert stranger.client.get(f"{base}/{path}").status_code == 404
    assert stranger.client.post(f"{base}/quest/done").status_code == 404
    assert stranger.client.put(f"{base}/about", json={"about": "x"}).status_code == 404
    assert stranger.client.get(f"/api/words/quest/{quest['id']}").status_code == 404


def test_timeline_shows_only_what_was_shared_with_the_group(make_user, make_group):
    amma, appa = make_user("Amma"), make_user("Appa")
    group = make_group(amma, members=[appa])
    for visibility in ("group", "private", "people"):
        _seed_memory(group, amma, visibility, f"m-{visibility}")
    for who in (amma, appa):
        items = who.client.get(f"/api/groups/{group['id']}/journal").json()["items"]
        assert [i["memory"]["title"] for i in items if i["kind"] == "memory"] == ["m-group"]


def test_about_takes_known_interests_only(make_user, make_group):
    amma = make_user("Amma")
    url = f"/api/groups/{make_group(amma)['id']}/about"
    saved = amma.client.put(url, json={"about": " We  cook ", "interests": ["food"]})
    assert saved.json()["about"] == "We cook" and saved.json()["interests"] == ["food"]
    assert amma.client.put(url, json={"interests": ["gossip"]}).status_code == 400


def test_home_reads_quests_without_making_any(make_user, make_group, fake_clock):
    amma, other = make_user("Amma"), make_user("Other")
    group = make_group(amma)
    assert amma.client.get("/api/quests/today").json() == []
    title = amma.client.get(f"/api/groups/{group['id']}/quest").json()["title"]
    (found,) = amma.client.get("/api/quests/today").json()
    assert (found["title"], found["state"]) == (title, "open")
    assert other.client.get("/api/quests/today").json() == []


def test_a_step_is_words_and_not_the_name_of_an_action():
    quest = {"title": "Old photo", "body": "Guess it.", "minutes": 5, "action": "game"}
    assert make._quest(quest | {"steps": ["game"]}) is None
    assert make._quest(quest | {"steps": ["action: game"]}) is None
    good = make._quest(quest | {"steps": ["action: game", "Pick an old photo."]})
    assert good["steps"] == ["Pick an old photo."]
    assert good["action"] == "game"
    film = {"title": "Guess the film", "steps": ["Give one clue."], "action": "game"}
    assert make._quest(quest | film)["action"] == "done"  # the game is only for old photos

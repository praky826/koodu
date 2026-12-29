"""Ask Koodu: what the family map and an answer may show, to whom, and what is left when an
echo changes or goes. The AI is the plain rules, or a pretended Sarvam; nothing here says how
good real answers are (tools/ask_eval.py measures that)."""

import array
import asyncio
import importlib
import io
import json
import sys
import uuid
from datetime import timedelta
from pathlib import Path

import httpx
import pytest
from conftest import START
from helpers import KEY, live_settings, pretend_sarvam, rows, wav
from koodu import ai, config, db, scheduler
from koodu.ai import ask, client, spend, words
from koodu.features.ask import agent, by_hand, index
from koodu.features.ask.graph import Graph, member, take_away
from koodu.features.memories import sample as stories
from PIL import Image

SEWING = "Our wedding was in Madurai. My brother Raman brought a sewing machine."
SCHOOL = "Raman played the harmonium at the temple festival in 1979."


@pytest.fixture
def family(make_user, make_group):
    paati, appa, arjun, other = (make_user(n) for n in ("Lakshmi", "Appa", "Arjun", "Other"))
    group = make_group(paati, members=[appa, arjun])
    make_group(other)
    for user in (paati, appa, arjun, other):
        agree(user)
    return paati, appa, arjun, other, group


@pytest.fixture
def reads(new_client):
    """The echoes are read, as they are in the background of the running app."""
    return lambda: asyncio.run(index.read_all())


def agree(user, yes=True) -> None:
    assert user.client.put("/api/reading", json={"yes": yes}).json() == {"yes": yes}


def tell(user, group, text, visibility="group", to=(), **extra) -> str:
    data = {
        "g": group["id"],
        "client_id": str(uuid.uuid4()),
        "kind": "text",
        "text": text,
        "visibility": visibility,
        "to": json.dumps(list(to)),
        **extra,
    }
    response = user.client.post("/api/memories", data=data)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def see(user, group) -> dict:
    response = user.client.get(f"/api/groups/{group['id']}/map")
    assert response.status_code == 200, response.text
    return response.json()


def names(user, group) -> set[str]:
    return {one["name"] for one in see(user, group)["all"]}


def find(user, group, name) -> dict:
    return next(one for one in see(user, group)["all"] if one["name"] == name)


def put(user, group, question, thread=None):
    body = {"question": question, "thread": thread}
    return user.client.post(f"/api/groups/{group['id']}/ask", json=body)


def asked(user, group, question, thread=None) -> dict:
    response = put(user, group, question, thread)
    assert response.status_code == 200, response.text
    return response.json()


# --- who may see what ---------------------------------------------------------------------


def test_the_map_holds_only_what_each_person_may_open(family, reads):
    paati, appa, arjun, other, group = family
    tell(paati, group, "I hid the ring at Kanchipuram.", "private")
    tell(paati, group, "We walked to Rameswaram.", "selected", [appa.id])
    tell(paati, group, "We lived in Madurai.")
    assert see(arjun, group)["waiting"] == 1  # not 3: that would tell of the others
    reads()
    assert {"Kanchipuram", "Rameswaram", "Madurai"} <= names(paati, group)
    assert names(appa, group) == {"Lakshmi", "Rameswaram", "Madurai"}
    assert names(arjun, group) == {"Lakshmi", "Madurai"}
    assert other.client.get(f"/api/groups/{group['id']}/map").status_code == 404

    hidden = find(paati, group, "Kanchipuram")["id"]
    fact = paati.client.get(f"/api/map/{hidden}").json()["facts"][0]["id"]
    for user in (appa, other):
        assert user.client.get(f"/api/map/{hidden}").status_code == 404
        assert user.client.patch(f"/api/map/{hidden}", json={"name": "x"}).status_code == 404
        assert user.client.patch(f"/api/facts/{fact}", json={"removed": True}).status_code == 404
        assert user.client.post(f"/api/map/{hidden}/part").status_code == 404
    mine = find(appa, group, "Madurai")["id"]
    for way in ("same", "apart"):
        refused = appa.client.post(f"/api/map/{mine}/{way}", json={"other": hidden})
        assert refused.status_code == 404


def test_an_answer_never_rests_on_an_echo_the_asker_may_not_open(family, reads):
    paati, _, arjun, other, group = family
    tell(paati, group, "The gold ring is hidden at Kanchipuram.", "private")
    reads()
    question = "Where is the gold ring hidden?"
    assert asked(paati, group, question)["turns"][0]["state"] == "found"
    mine = asked(arjun, group, question)["turns"][0]
    assert mine["state"] == "none" and not mine["echoes"]
    assert "Kanchipuram" not in json.dumps(mine)
    assert put(other, group, question).status_code == 404


def test_questions_are_private_and_can_be_removed(family, reads):
    paati, _, arjun, _, group = family
    tell(paati, group, SEWING)
    reads()
    thread = asked(arjun, group, "Who brought the sewing machine?")["id"]
    assert paati.client.get(f"/api/ask/{thread}").status_code == 404
    assert paati.client.delete(f"/api/ask/{thread}").status_code == 404
    assert put(paati, group, "And then?", thread).status_code == 404
    assert paati.client.get(f"/api/groups/{group['id']}/ask").json() == []
    assert [t["id"] for t in arjun.client.get(f"/api/groups/{group['id']}/ask").json()] == [thread]
    assert arjun.client.delete(f"/api/ask/{thread}").status_code == 204
    assert not rows("SELECT * FROM ask_turn") and not rows("SELECT * FROM ask_turn_source")


def test_someone_blocked_is_on_neither_map(family, reads):
    paati, appa, arjun, _, group = family
    tell(paati, group, "Arjun and I went to Madurai.")
    tell(appa, group, "I saw rain in Salem.")
    reads()
    assert {"Arjun", "Salem"} <= names(paati, group)
    assert paati.client.post("/api/blocks", json={"user_id": appa.id}).status_code < 300
    assert "Salem" not in names(paati, group) and "Appa" not in names(paati, group)
    assert paati.client.post("/api/blocks", json={"user_id": arjun.id}).status_code < 300
    assert "Arjun" not in names(paati, group)


# --- when an echo changes or goes ------------------------------------------------------------


def test_an_answer_goes_with_the_echo_it_came_from(family, reads):
    paati, _, arjun, _, group = family
    tell(paati, group, SCHOOL)
    id = tell(paati, group, SEWING)
    reads()
    thread = asked(arjun, group, "Who brought the sewing machine?")
    assert thread["turns"][0]["echoes"][0]["id"] == id

    def now() -> dict:
        return arjun.client.get(f"/api/ask/{thread['id']}").json()["turns"][0]

    def share(visibility):
        changed = paati.client.patch(f"/api/memories/{id}", json={"visibility": visibility})
        assert changed.status_code == 200

    share("private")
    assert now()["state"] == "gone" and "sewing" not in now()["answer"]
    assert not now()["steps"] and not now()["echoes"]
    share("group")
    assert now()["state"] == "found"
    paati.client.patch(f"/api/memories/{id}", json={"words": "It was a quiet wedding."})
    assert now()["state"] == "gone"
    assert not [t for t in rows("SELECT * FROM ask_turn") if "sewing machine." in t["answer"]]


def test_a_deleted_echo_leaves_nothing_on_the_map(family, reads):
    paati, _, arjun, _, group = family
    id = tell(paati, group, SEWING)
    tell(paati, group, SCHOOL)
    reads()
    asked(arjun, group, "Who brought the sewing machine?")
    assert "Madurai" in names(arjun, group)
    assert paati.client.delete(f"/api/memories/{id}").status_code == 204
    assert "Madurai" not in names(arjun, group) and "1979" in names(arjun, group)
    for table in ("ask_mention", "ask_fact", "ask_vector", "ask_done", "ask_turn_source"):
        assert not rows(f"SELECT * FROM {table} WHERE memory_id = ?", id), table
    assert not rows("SELECT * FROM ask_entity WHERE key LIKE '%madurai%'")
    assert not [t for t in rows("SELECT * FROM ask_turn") if t["answer"]]


def test_changed_words_are_read_again_each_time(family, reads):
    paati, _, _, _, group = family
    id = tell(paati, group, "We lived in Madurai.")
    reads()
    for place, old in (("Salem", "Madurai"), ("Madurai", "Salem"), ("Salem", "Madurai")):
        change = {"words": f"We lived in {place}."}
        assert paati.client.patch(f"/api/memories/{id}", json=change).status_code == 200
        assert old not in names(paati, group)  # at once, before it is read again
        reads()
        assert place in names(paati, group) and old not in names(paati, group)
    reads()
    assert len(rows("SELECT * FROM ask_vector")) == 1


def test_reading_never_holds_up_the_scheduler(family, monkeypatch):
    paati, _, _, _, group = family
    tell(paati, group, "We lived in Madurai.")
    order = []

    async def slow(*args):
        await asyncio.sleep(0.2)
        order.append("read")
        raise index.NotRead

    async def look():
        monkeypatch.setattr(index, "read", slow)
        await scheduler.tick()
        order.append("tick done")
        await scheduler.tick()  # does not start a second reader
        await asyncio.gather(*index._reading.values())

    asyncio.run(look())
    assert order == ["tick done", "read"]


def test_a_failed_reading_is_tried_again_and_then_left(live, fake_clock):
    small(("m", "We lived in Madurai.", "group"))
    live.fail = 500

    def tries() -> int:
        asyncio.run(index.read_all())
        return len(live.at("/v2/chat/completions"))

    assert [tries(), tries()] == [1, 1]  # not at once
    for n in range(2, 5):
        fake_clock.advance(hours=1)
        assert tries() == n
    fake_clock.advance(days=2)
    assert tries() == 4
    with db.write() as conn:
        assert index.waiting(conn, "g", {"m"}) == 0  # the screen does not wait for ever
        conn.execute("UPDATE memory SET text = 'We lived in Salem.' WHERE id = 'm'")
    assert tries() == 5


# --- names ---------------------------------------------------------------------------------------


def test_my_father_is_not_your_father_until_the_family_says_so(family, reads):
    paati, appa, arjun, _, group = family
    tell(paati, group, "என் அப்பா காலையில் வானொலி கேட்பார்.")
    tell(arjun, group, "My father fixed the radio.")
    reads()
    fathers = [one for one in see(arjun, group)["all"] if one.get("kin") == "father"]
    assert {one["of"] for one in fathers} == {"Lakshmi", "Arjun"}
    # The member called Appa may be either one's father. It is asked, never assumed.
    pairs = see(arjun, group)["same"]
    assert all("Appa" in (p["a"]["name"], p["b"]["name"]) for p in pairs) and len(pairs) == 2

    his = next(one["id"] for one in fathers if one["of"] == "Arjun")
    hers = next(one["id"] for one in fathers if one["of"] == "Lakshmi")
    tell(appa, group, "I like the rain.")
    reads()
    dad = find(arjun, group, "Appa")["id"]
    assert arjun.client.post(f"/api/map/{hers}/apart", json={"other": dad}).status_code == 204
    joined = arjun.client.post(f"/api/map/{his}/same", json={"other": dad})
    assert joined.status_code == 200 and joined.json()["user_id"] == appa.id
    assert "fixed the radio" in json.dumps(joined.json()["facts"])
    assert see(paati, group)["same"] == []
    # And undone.
    assert arjun.client.post(f"/api/map/{his}/part").status_code == 204
    assert arjun.client.get(f"/api/map/{his}").json()["id"] == his
    assert see(paati, group)["same"] == []


def test_the_father_i_chose_is_the_father_in_my_echoes_and_only_for_me(family, reads):
    paati, appa, arjun, _, group = family
    tell(arjun, group, "My father fixed the radio.")
    tell(appa, group, "I like the rain.")
    reads()
    path = f"/api/people/{appa.id}/called"
    assert arjun.client.put(path, json={"word": "Dada", "kin": "father"}).status_code == 204
    seen = see(arjun, group)
    assert not [one for one in seen["all"] if one.get("kin") == "father"] and seen["same"] == []
    dad = find(arjun, group, "Appa")
    assert dad["mine"] == {"called": "Dada", "kin": "father"}
    page = arjun.client.get(f"/api/map/{dad['id']}").json()
    assert "fixed the radio" in json.dumps(page["facts"]) and page["joined"] == []
    assert [e["words"] for e in page["told"]] == ["I like the rain."]
    assert [e["words"] for e in page["also"]] == ["My father fixed the radio."]
    # Paati sees what she saw before, and nothing of what Arjun chose.
    hers = paati.client.get(f"/api/groups/{group['id']}/map").text
    assert '"of":"Arjun"' in hers and "Dada" not in hers
    assert find(paati, group, "Appa")["mine"] == {"called": None, "kin": None}


def test_my_fathers_father_is_known_from_what_i_chose(family, reads):
    thatha, anand, nila, _, group = family
    tell(anand, group, "My father fixed the radio.")
    reads()
    for person, kin in ((anand, "father"), (thatha, "fathers_father")):
        path = f"/api/people/{person.id}/called"
        assert nila.client.put(path, json={"word": "", "kin": kin}).status_code == 204
    him = next(one for one in see(nila, group)["all"] if one["user_id"] == thatha.id)
    assert "fixed the radio" in nila.client.get(f"/api/map/{him['id']}").text
    assert '"kin":"father"' in anand.client.get(f"/api/groups/{group['id']}/map").text
    assert not any(one["user_id"] == thatha.id for one in see(anand, group)["all"])


def test_family_words_of_every_language_name_the_right_relation():
    said = {
        "mother": "அம்மா माँ आई ಅಮ್ಮ అమ్మ അമ്മ মা મમ્મી ਮੰਮੀ ମାଆ",
        "father": "அப்பா पापा बाबा ಅಪ್ಪ నాన్న അച്ഛൻ বাবা પપ્પા ਪਾਪਾ ବାପା",
        "grandmother": "பாட்டி दादी नानी आजी ಅಜ್ಜಿ అమ్మమ్మ അമ്മമ്മ ঠাকুমা દાદી ਨਾਨੀ ଜେଜେମା",
        "uncle": "சித்தப்பா चाचा काका ಸೋದರಮಾವ మేనమామ അമ്മാവൻ মামা મામા ਤਾਇਆ ମାମୁଁ",
        "aunt": "பெரியம்மா मौसी मावशी ಚಿಕ್ಕಮ್ಮ పెద్దమ్మ അമ്മായി পিসি ફોઈ ਭੂਆ ପିଉସୀ",
    }
    for kin, them in said.items():
        assert {word: words.kin_of(word) for word in them.split()} == dict.fromkeys(
            them.split(), kin
        )
    # With an ending: "to grandmother" is not "to mother".
    assert words.kin_of("അമ്മമ്മയോട്") == words.kin_of("అమ్మమ్మకు") == "grandmother"


def test_everyone_in_the_courtyard_is_on_the_map_before_any_echo(family):
    _, _, arjun, other, group = family
    seen = see(arjun, group)
    assert seen["all"] == []
    assert {one["name"] for one in seen["quiet"]} == {"Lakshmi", "Appa", "Arjun"}
    assert other.client.get(f"/api/groups/{group['id']}/map").status_code == 404


def test_a_question_about_appa_is_about_the_one_i_call_appa(live):
    graph = small(("m", "I bought a scooter.", "group"))
    with db.write() as conn:
        conn.execute("UPDATE app_user SET name = 'Suresh' WHERE id = 'you'")
        conn.execute("INSERT INTO kin VALUES ('me', 'you', 'father')")
        conn.execute("INSERT INTO called VALUES ('me', 'you', 'Appa')")
        member(conn, "g", "you")
        graph = Graph(conn, "me", "g")
    asker = agent.Asker(graph, ai.Ctx("ask", "me"))
    assert asker._now()["family"] == [{"name": "Suresh", "called": "Appa", "is_their": "father"}]
    for asked in ("When did Appa buy it?", "என் அப்பா எப்போது வாங்கினார்?", "What did my father buy?"):
        assert asker._named(asked).endswith(" Suresh"), asked
    assert asker._named("Who bought it?") == "Who bought it?"
    with db.write() as conn:  # and nothing of it among friends
        conn.execute("UPDATE grp SET type = 'friends' WHERE id = 'g'")
        asker = agent.Asker(Graph(conn, "me", "g"), ai.Ctx("ask", "me"))
    assert "family" not in asker._now() and asker._named("When did Appa buy it?").endswith("it?")


def test_a_name_can_be_changed_but_not_a_members(family, reads):
    paati, _, arjun, _, group = family
    tell(paati, group, "We lived in Madurai with Arjun.")
    reads()
    place = find(arjun, group, "Madurai")["id"]
    assert (
        arjun.client.patch(f"/api/map/{place}", json={"name": "Old Madurai"}).json()["name"]
        == "Old Madurai"
    )
    assert "Old Madurai" in names(paati, group)
    assert arjun.client.patch(f"/api/map/{place}", json={"name": " "}).json()["name"] == "Madurai"
    him = find(paati, group, "Arjun")["id"]
    assert paati.client.patch(f"/api/map/{him}", json={"name": "x"}).status_code == 400


def test_a_name_only_a_private_echo_uses_stays_private(family, reads):
    paati, _, arjun, _, group = family
    tell(paati, group, "The market in Madurai was loud.")
    tell(paati, group, "Only I call it that, in Madura town.", "private")
    reads()
    a, b = find(paati, group, "Madurai")["id"], find(paati, group, "Madura")["id"]
    assert any({p["a"]["id"], p["b"]["id"]} == {a, b} for p in see(paati, group)["same"])
    assert paati.client.post(f"/api/map/{a}/same", json={"other": b}).status_code == 200
    seen = arjun.client.get(f"/api/map/{a}").json()
    assert seen["called"] == ["Madurai"] and seen["joined"] == [] and seen["echoes"] == 1


def test_a_fact_taken_away_can_come_back(family, reads):
    paati, _, arjun, _, group = family
    tell(paati, group, "We lived in Madurai.")
    reads()
    place = find(arjun, group, "Madurai")["id"]
    fact = arjun.client.get(f"/api/map/{place}").json()["facts"][0]
    assert fact["quote"] == "We lived in Madurai."
    for removed, left in ((True, 0), (False, 1)):
        done = arjun.client.patch(f"/api/facts/{fact['id']}", json={"removed": removed})
        assert done.status_code == 204
        assert len(paati.client.get(f"/api/map/{place}").json()["facts"]) == left


# --- finding and answering, by the plain rules ---------------------------------------------------


def test_a_link_leads_to_an_echo_that_search_alone_does_not_find(family, reads):
    paati, _, arjun, _, group = family
    for n in range(6):  # nearer in words, and no help
        tell(paati, group, f"The sewing machine needed oil again, week {n}.")
    tell(paati, group, "The sewing machine came with Raman, from Madurai.")
    far = tell(paati, group, "In Madurai he ate four laddus and slept.")
    reads()
    with db.read() as conn:
        graph = Graph(conn, arjun.id, group["id"])
    asker = agent.Asker(graph, ai.Ctx("ask"))
    question = "Raman sewing machine laddus"
    linked = asyncio.run(agent.run(asker, question))
    assert far in linked.read
    assert {s["do"] for s in linked.steps} <= {"search", "follow", "replies"}


def test_the_reply_is_read_with_its_story(family, reads):
    paati, appa, arjun, _, group = family
    story = tell(appa, group, "The first thing I bought was a light blue scooter.")
    reply = tell(paati, group, "He has left out that we both walked home.", reply_to=story)
    reads()
    turn = asked(arjun, group, "Who walked home when the blue scooter was bought?")["turns"][0]
    assert {e["id"] for e in turn["echoes"]} == {story, reply}
    assert turn["source"] == "fake"  # and the screen says it is a sample
    assert next(e for e in turn["echoes"] if e["id"] == reply)["open"] == story


def test_a_follow_up_goes_on_from_the_last_question(family, reads):
    paati, _, arjun, _, group = family
    id = tell(paati, group, "Raman sang at the wedding in Madurai. Selvi danced there too.")
    reads()
    first = asked(arjun, group, "Who sang at the wedding?")
    second = asked(arjun, group, "Who else?", first["id"])
    assert len(second["turns"]) == 2
    turn = second["turns"][1]
    assert turn["echoes"][0]["id"] == id and "Selvi" in turn["answer"]


def test_a_group_with_no_echoes_and_a_bad_question(family):
    _, _, arjun, _, group = family
    assert asked(arjun, group, "Where was the wedding?")["turns"][0]["state"] == "none"
    assert put(arjun, group, "   ").status_code == 400
    assert put(arjun, group, "x" * 301).status_code in (400, 422)
    assert put(arjun, group, "Again?", "no-such-thread").status_code == 404


def test_questions_have_a_limit(family):
    _, _, arjun, _, group = family
    codes = [put(arjun, group, "Where?").status_code for _ in range(61)]
    assert codes[0] == 200 and codes[-1] == 429


# --- the checks on what a model says --------------------------------------------------


def test_a_fact_must_quote_the_echo():
    text = "மதுரைக்குப் போனோம். Raman sang there."
    line = {"name": "", "latin": "", "kind": "person", "kin": ""}
    found = {
        "names": [
            line | {"name": "மதுரை", "latin": "Madurai", "kind": "place"},
            line | {"name": "Raman", "latin": "Raman"},
            line | {"name": "Krishnan", "latin": "Krishnan"},  # nobody said this
            "not an object",
        ],
        "facts": [
            {"a": "Raman", "relation": "went_to", "b": "மதுரை", "quote": "Raman sang"},
            {"a": "Raman", "relation": "went_to", "b": "மதுரை", "quote": "Raman flew there"},
            {"a": "Raman", "relation": "stole", "b": "", "quote": "Raman sang"},
            {"a": "Krishnan", "relation": "met", "b": "Raman", "quote": "Raman sang"},
            {"a": "teller", "relation": "met", "b": "Raman", "quote": "Raman sang"},
            {"a": "", "relation": "met", "b": "Raman", "quote": "Raman sang"},
        ],
    }
    out = ask.tidy(found, text)
    assert [n["name"] for n in out["names"]] == ["மதுரை", "Raman"]
    assert out["facts"] == [{"a": 2, "relation": "went_to", "b": 1, "quote": "Raman sang there."}]


def test_family_words_beat_the_models_reading_of_them():
    one = {"name": "அண்ணன் ராமன்", "latin": "Raman", "kind": "person", "kin": "mother"}
    out = ask.tidy({"names": [one], "facts": []}, "என் அண்ணன் ராமன் வந்தார்.")
    assert out["names"][0]["kin"] == "brother"


def test_words_with_other_endings_are_the_same_word():
    assert words.same("மதுரையில்", "மதுரைக்கு") and words.same("walk", "walked")
    assert not words.same("மதுரை", "மகள்") and not words.same("ring", "rain")
    assert words.split("காலையில் ஐந்து மணி!") == ["காலையில்", "ஐந்து", "மணி"]


def test_only_names_that_can_be_one_person_are_asked_about():
    could = words.could_be
    assert could("mother", "Arjun", "Amma Revathi") and could("mother", "Appa", "Paati Lakshmi")
    assert could("sister", "Appa Suresh", "Kamala Athai") and could("aunt", "Meera", "Kamala Athai")
    assert not could("mother", "Paati Lakshmi", "Amma Revathi")
    assert not could("father", "Kamala Athai", "Appa Suresh")
    assert not could("sister", "Appa Suresh", "Amma Revathi")
    assert words.own_name("my elder brother Raman") == "raman"
    assert words.own_name("என் அண்ணன்") == "" and words.own_name("அண்ணன் ராமன்") == "ராமன்"


@pytest.mark.parametrize(
    ("text", "name", "guess", "kin", "whose"),
    [
        ("My brother Raman came.", "Raman", "brother", "brother", ""),
        ("என் அண்ணன் ராமன் வந்தார்.", "ராமன்", "brother", "brother", ""),
        ("I sewed for Suresh.", "Suresh", "father", "", ""),  # nothing here says father
        ("என் அம்மா ராமனுக்குச் சாதம் தந்தார்.", "ராமன்", "", "", ""),
        ("ஜோசப்பின் அண்ணன் வந்தார்.", "ஜோசப்பின் அண்ணன்", "brother", "brother", "ஜோசப்பின்"),
        ("Joseph's brother came.", "brother", "brother", "brother", "joseph's"),
        ("Joseph's brother came.", "Joseph", "brother", "", ""),
        ("He met his elder sister Selvi.", "Selvi", "sister", "sister", "his"),
        ("My father's radio broke.", "father", "father", "father", ""),
        ("என் அப்பாவின் வானொலி.", "அப்பா", "father", "father", ""),
    ],
)
def test_whose_family_word_it_is(text, name, guess, kin, whose):
    assert words.kin_here(name, guess, text) == (kin, whose)


def test_someone_elses_brother_is_not_mine():
    one = {"kind": "person", "kin": "brother"}
    found = {
        "names": [
            one | {"name": "ஜோசப்", "latin": "Joseph", "kin": ""},
            one | {"name": "அண்ணன்", "latin": "brother"},
        ],
        "facts": [{"a": "அண்ணன்", "relation": "gave", "b": "", "quote": "பணம் தந்தார்"}],
    }
    out = ask.tidy(found, "ஜோசப்பின் அண்ணன் பணம் தந்தார்.")
    assert [(n["name"], n["kin"]) for n in out["names"]] == [("ஜோசப்", ""), ("ஜோசப்பின் அண்ணன்", "")]
    assert out["facts"][0]["a"] == 2


def test_a_time_is_a_date_or_nothing():
    names = [
        {"name": n, "latin": latin, "kind": "time", "kin": ""}
        for n, latin in (("1968", "1968"), ("three days", "three days"), ("பொங்கல்", "Pongal"))
    ]
    out = ask.tidy({"names": names, "facts": []}, "1968, three days, பொங்கல்.")
    assert [n["latin"] for n in out["names"]] == ["1968", "Pongal"]


def test_a_brother_with_a_name_is_that_person_for_everyone(live):
    small(("m", "என் அண்ணன் ராமன் வந்தார்.", "group"), ("n", "Raman Maama sang.", "group"))

    def name(said, latin, kin):
        return {
            "names": [{"name": said, "latin": latin, "kind": "person", "kin": kin}],
            "facts": [],
        }

    # Newest first, and of two from one moment, the later one.
    says(live, name("Raman Maama", "Raman Maama", "uncle"), name("ராமன்", "Raman", "brother"))
    asyncio.run(index.read_all())
    with db.read() as conn:
        graph = Graph(conn, "me", "g")
    raman = [e for e in graph.entities.values() if not e.user_id]
    assert len(raman) == 1 and raman[0].echoes == {"m", "n"}


def test_one_fact_told_from_both_sides_is_shown_once_and_taken_away_whole(live):
    small(("m", "My brother Raman came.", "group"))
    fact = {"relation": "sibling_of", "quote": "My brother Raman came."}
    said = {
        "names": [{"name": "Raman", "latin": "Raman", "kind": "person", "kin": "brother"}],
        "facts": [fact | {"a": "Raman", "b": "speaker"}, fact | {"a": "speaker", "b": "Raman"}],
    }
    says(live, said)
    asyncio.run(index.read_all())

    def graph() -> Graph:
        with db.read() as conn:
            return Graph(conn, "me", "g")

    assert len(graph().facts) == 1
    with db.write() as conn:
        take_away(conn, graph(), graph().facts[0].id, True)
    assert not graph().facts


def test_the_sample_family_is_read_by_hand_and_true_to_its_words():
    told = {s["key"]: s["words"] for s in stories.STORIES}
    assert set(by_hand.BY_KEY) == set(told)
    for key, found in [*by_hand.BY_KEY.items(), ("reply", by_hand.REPLY)]:
        text = told.get(key) or stories.REPLY["words"]
        assert all(f["quote"] in text for f in found["facts"]), key
        assert all(f["relation"] in ask.RELATIONS for f in found["facts"]), key
        top = len(found["names"])
        assert all(-2 <= n <= top for f in found["facts"] for n in (f["a"], f["b"])), key


# --- with a pretended Sarvam ------------------------------------------------------


@pytest.fixture
def live(tmp_path, fake_clock, monkeypatch):
    fake_clock.set(START + timedelta(days=400))
    live_settings(monkeypatch, tmp_path)
    env = {"SARVAM_MODE": "live", "SARVAM_API_KEY": KEY}
    config.use(config.load({"KOODU_DATA": str(tmp_path), "KOODU_TEST": "1", **env}))
    db.init()
    with pretend_sarvam() as fake:
        yield fake


def says(live, *answers):
    """Chat answers, in order; the last one repeats."""
    left = [json.dumps(a, ensure_ascii=False) if isinstance(a, dict) else a for a in answers]
    usual = type(live)._chat.__get__(live)

    def chat(body):
        live.text = left.pop(0) if len(left) > 1 else left[0]
        return usual(body)

    live._chat = chat


def test_embeddings_are_asked_for_in_the_way_the_model_needs(live):
    found = asyncio.run(ask.embed(["one", "two"], False, ai.Ctx("ask")))
    sent = live.at("/v2/embeddings")
    assert sent == [
        {
            "model": "embeddinggemma-2",
            "input": ["title: none | text: one", "title: none | text: two"],
        }
    ]
    assert found.source == "sarvam" and len(array.array("f", found.value[0])) == 768
    asyncio.run(ask.embed(["who"], True, ai.Ctx("ask")))
    assert live.at("/v2/embeddings")[1]["input"] == ["task: search result | query: who"]
    assert live.requests[0].headers["api-subscription-key"] == KEY


def test_an_answer_must_name_its_echoes_and_pass_the_second_check(live):
    evidence = {"echoes": [{"n": 1, "by": "Paati", "told": "We lived in Madurai."}], "links": []}
    good = {"known": True, "answer": "Paati lived in Madurai.", "from": [1]}

    def answer(said):
        says(live, said)
        return asyncio.run(ask.answer("Where?", evidence, ai.Ctx("ask"))).value

    assert answer(good) == {"answer": "Paati lived in Madurai.", "from": [1], "missing": ""}
    assert answer(good | {"from": [7]})["answer"] == ""  # no such echo
    assert answer(good | {"known": False})["answer"] == ""
    assert answer("not json") is None
    live.yes = 0.2  # Prism is not sure
    assert answer(good) == {"answer": "", "from": [1], "unsure": True}


def test_a_refused_answer_is_written_once_more_and_checked_again(live):
    """One stretched clause used to sink an answer that the echoes do hold."""
    evidence = {"echoes": [{"n": 1, "by": "Paati", "told": "We lived in Madurai."}], "links": []}
    says(
        live,
        {"known": True, "answer": "Paati loved living in Madurai.", "from": [1]},
        {"known": True, "answer": "Paati lived in Madurai.", "from": [1]},
    )
    usual = live._decide

    def decide(body):
        live.yes = 0.1 if "loved" in json.dumps(body) else 0.95
        return usual(body)

    live._decide = decide
    said = asyncio.run(ask.answer("Where?", evidence, ai.Ctx("ask"))).value
    assert said["answer"] == "Paati lived in Madurai." and "draft" not in said


@pytest.mark.parametrize("listed", [["a ride to the temple"], [], None, "a ride", [3, " "]])
def test_a_wish_is_not_told_as_done(live, listed):
    """The first check passes it when it hides in half a sentence; the list is checked too."""
    told = "He asked for a ride to the temple."
    evidence = {"echoes": [{"n": 1, "by": "Appa", "told": told}], "links": []}
    says(live, {"not_done": listed, "known": True, "answer": "They rode there.", "from": [1]})
    usual, asked = live._decide, []

    def decide(body):
        wishes = body["state"].get("not_done")
        asked.append(wishes)
        live.yes = 0.1 if wishes else 0.95
        return usual(body)

    live._decide = decide
    said = asyncio.run(ask.answer("Where?", evidence, ai.Ctx("ask"))).value
    if listed == ["a ride to the temple"]:
        assert said == {"answer": "", "from": [1], "unsure": True}
        assert asked == [None, listed] * 2  # written twice, and both checks each time
    else:
        assert said["answer"] == "They rode there." and asked == [None]


def test_related_echoes_are_picked_from_what_was_read_and_checked(live):
    told = ["We had a radio.", "Say more.", "The bus was late.", "A radio is heard."]
    echoes = [{"n": n, "by": "Paati", "told": one} for n, one in enumerate(told, 1)]
    echoes[3]["answers"] = 1
    picks = [
        *({"n": 9, "line": "No such echo"}, {"n": "1", "line": "x"}, "junk", {"n": 3}),
        *({"n": 1, "line": "Paati tells of a radio."}, {"n": 1, "line": "Again"}),
        *({"n": 4, "line": "INVENTED"}, {"n": 2, "line": "FAR away"}),
    ]
    says(live, {"related": picks})
    usual, asked = live._decide, []

    def decide(body):
        state = body["state"]
        asked.append(state)
        live.yes = 0.1 if state.get("line") == "INVENTED" else 0.95
        live.yes = 0.1 if "FAR" in state.get("in_short", "") else live.yes
        return usual(body)

    live._decide = decide
    evidence = {"echoes": echoes, "links": []}
    found = asyncio.run(ask.related("What colour was the radio?", evidence, ai.Ctx("ask")))
    assert found == [(1, "Paati tells of a radio."), (4, "")]  # a stretched line is left out
    assert any(s["echo"].get("said_in_reply_to") == told[0] for s in asked)
    for nothing in ({"related": []}, {"related": "x"}, "not json"):
        says(live, nothing)
        assert asyncio.run(ask.related("Radio?", evidence, ai.Ctx("ask"))) == []


def test_no_answer_offers_related_echoes_and_says_that_they_are_not_it(
    make_user, make_group, reads, monkeypatch
):
    paati, arjun = make_user("Lakshmi"), make_user("Arjun")
    group = make_group(paati, members=[arjun])
    agree(paati)
    agree(arjun)
    first = tell(paati, group, SEWING)
    reads()

    async def nothing(*_):
        return ai.AiResult({"answer": "", "from": []}, "sarvam")

    async def related(question, evidence, ctx, photo=None):
        return [(1, "Lakshmi tells of a sewing machine.")] if evidence["echoes"] else []

    monkeypatch.setattr(ask, "answer", nothing)
    monkeypatch.setattr(ask, "related", related)
    thread = asked(arjun, group, "What did the sewing machine cost?")
    turn = thread["turns"][0]
    assert turn["state"] == "none" and turn["answer"] == "" and turn["near"]
    assert [(e["id"], e["line"]) for e in turn["echoes"]] == [
        (first, "Lakshmi tells of a sewing machine.")
    ]
    assert turn["say"].startswith("I could not find that exactly. ")
    assert "not the answer" in turn["say"] and turn["say"].endswith(turn["echoes"][0]["line"])
    assert turn["steps"][-1]["do"] == "related" and "lines" not in turn["steps"][-1]

    # Taken back by its teller: the line made from the echo goes with it.
    agree(paati, False)
    turn = arjun.client.get(f"/api/ask/{thread['id']}").json()["turns"][0]
    assert turn["state"] == "gone" and not turn["echoes"]
    assert not rows("SELECT 1 FROM ask_turn WHERE steps_json LIKE '%sewing machine.%'")


def small(*echoes) -> Graph:
    """Me and you in one courtyard, and what you told: (id, words, visibility). As I see it."""
    now = "2026-12-01T00:00:00Z"
    with db.write() as conn:
        for id in ("me", "you"):
            conn.execute(
                "INSERT INTO app_user(id, handle, name, created_at) VALUES (?1, ?1, ?1, ?2)",
                (id, now),
            )
            conn.execute("INSERT INTO ask_agree(user_id, yes, at) VALUES (?, 1, ?)", (id, now))
        conn.execute("INSERT INTO grp(id, name, creator_id) VALUES ('g', 'G', 'me')")
        conn.executemany(
            "INSERT INTO member(group_id, user_id) VALUES ('g', ?)", [("me",), ("you",)]
        )
        conn.executemany(
            "INSERT INTO memory(id, client_id, author_id, group_id, kind, lang, text, state,"
            " visibility, created_at)"
            " VALUES (?1, ?1, 'you', 'g', 'text', 'en', ?2, 'ready', ?3, ?4)",
            [(*echo, now) for echo in echoes],
        )
        return Graph(conn, "me", "g")


def test_an_answer_in_the_wrong_language_is_asked_for_again(live):
    evidence = {"echoes": [{"n": 1, "by": "Paati", "told": "மதுரையில் இருந்தோம்."}], "links": []}
    tamil = {"known": True, "answer": "மதுரையில்.", "from": [1]}
    says(live, tamil, tamil | {"answer": "In Madurai."})
    out = asyncio.run(ask.answer("Where did they live?", evidence, ai.Ctx("ask")))
    assert out.value["answer"] == "In Madurai."
    assert words.script("paati enga poanga?") == "Latin" and words.script("எங்கே?") == "Tamil"


def test_no_model_can_reach_an_echo_by_asking_for_it(live):
    graph = small(("open", "The open story.", "group"), ("shut", "The shut story.", "private"))
    says(
        live,
        {"question": "What is shut?", "searches": ["shut story", "you"]},
        {"do": "follow", "who": 99, "words": "shut"},
        {"known": True, "answer": "It is shut.", "from": [2]},
    )
    out = asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask", "me")), "What is shut?"))
    assert out.read == ["open"] and out.state == "none" and not out.answer
    assert "The open story" in live.raw and "The shut story" not in live.raw


def test_the_writer_is_told_the_day_of_each_echo_where_the_asker_lives(live):
    graph = small(("m", "We bought the lamp yesterday.", "group"))
    graph.open["m"] = dict(graph.open["m"]) | {"created_at": "2026-06-13T19:00:00.000000Z"}
    graph.echoes["m"] = graph.open["m"]
    asker = agent.Asker(graph, ai.Ctx("ask", "me"))
    shown = asker._evidence(["m"], [])
    assert shown["echoes"][0]["told_on"] == "Sunday 14 June 2026"  # past midnight in India
    assert shown["echoes"][0]["week_before"].endswith("Thu 11 Jun, Fri 12 Jun")
    assert shown["echoes"][0]["yesterday_was"] == "Saturday 13 June 2026"
    says(live, {"known": True, "answer": "On Saturday 13 June 2026.", "from": [1]})
    asyncio.run(ask.answer("When was the lamp bought?", shown, ai.Ctx("ask")))
    assert "Sunday 14 June 2026" in live.raw and shown["today"] in live.raw


def told_in(graph, days):
    for id, day in days.items():
        graph.open[id] = dict(graph.open[id]) | {"created_at": f"2026-{day}T10:00:00.000000Z"}
        graph.echoes[id] = graph.open[id]


def test_what_happened_in_a_month_is_answered_from_what_was_told_then(live):
    graph = small(
        ("early", "The cat came.", "group"),
        ("late", "We sold the car.", "group"),
        ("april", "In March I dream of March.", "group"),
        ("shut", "A secret of March.", "private"),
    )
    told_in(graph, {"early": "03-02", "late": "03-30", "april": "04-01"})
    asked = "What happened in March?"
    plan = {"question": asked, "searches": ["March"], "from": "2026-03-01", "to": "2026-03-31"}
    lines = [{"n": 2, "line": "They sold the car."}, {"n": 1, "line": "The cat came."}]
    says(live, plan, {"known": False}, {"items": [*lines, {"n": 9, "line": "No such echo."}]})
    out = asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask", "me")), asked))
    assert out.state == "found" and out.answer == "The cat came. They sold the car."
    assert out.read == out.cited == ["early", "late"]
    assert out.steps[0]["words"] == "1.3.2026 – 31.3.2026" and "A secret" not in live.raw


def test_days_without_echoes_change_nothing(live):
    graph = small(("m", "The cat came in 2004.", "group"))
    asked = "What happened in 2004?"
    plan = {"question": asked, "searches": ["2004"], "from": "2004-01-01", "to": "2004-12-31"}
    says(live, plan, {"known": True, "answer": "The cat came.", "from": [1]})
    out = asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask", "me")), asked))
    assert out.answer == "The cat came."


def test_long_echoes_fill_an_answer_sooner(live):
    many = [(f"m{n}", "Long story. " * 200, "group") for n in range(20)]
    asker = agent.Asker(small(*many), ai.Ctx("ask", "me"))
    read = []
    asker._add(read, [id for id, *_ in many])
    assert len(read) == agent.AT_LEAST


def test_an_answer_reads_only_so_many_echoes(live):
    many = [(f"m{n}", "Short.", "group") for n in range(40)]
    asker = agent.Asker(small(*many), ai.Ctx("ask", "me"))
    assert len(asker._add([], [id for id, *_ in many])) == agent.MOST_READ


def test_the_loop_ends_when_every_look_finds_something(live, monkeypatch):
    monkeypatch.setattr(agent, "PER_LOOK", 1)
    graph = small(*[(f"m{n}", f"A story {n}.", "group") for n in range(20)])
    asks = [{"do": "search", "who": 0, "words": f"story {n}"} for n in range(20)]
    says(live, {"question": "Which story?", "searches": ["story"]}, {"known": False}, *asks)
    asker = agent.Asker(graph, ai.Ctx("ask", "me"))
    looks = iter(graph.echoes)
    monkeypatch.setattr(asker.finder, "rank", lambda *a, **k: [(1.0, next(looks))])
    asyncio.run(agent.run(asker, "Which story?"))
    assert len(live.at("/v2/chat/completions")) == 1 + 1 + agent.MOST_ROUNDS + 1 + 1


def test_the_loop_ends_and_its_money_has_a_cap(live):
    graph = small(("m", "A story.", "group"))
    asks = [{"do": "search", "who": 0, "words": f"story {n}"} for n in range(20)]
    says(live, {"question": "Which story?", "searches": ["story"]}, *asks)
    asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask", "me")), "Which story?"))
    # Two looks that find nothing new are enough. The last call looks for related echoes.
    assert len(live.at("/v2/chat/completions")) == 1 + 1 + 2 + 1 + 1
    assert {r["feature"] for r in rows("SELECT DISTINCT feature FROM ai_spend")} == {"ask"}

    before = len(live.requests)
    with db.write() as conn:
        conn.execute(
            "INSERT INTO ai_spend(id, feature, micro_inr, state, created_at)"
            " VALUES ('x', 'ask', ?, 'final', '2026-12-01T00:00:00Z')",
            (spend.CAPS["ask"] * spend.RUPEE,),
        )
    out = asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask", "me")), "Which story?"))
    assert out.state == "failed" and len(live.requests) == before


def test_no_story_is_sent_to_a_tracing_service(family, reads, monkeypatch):
    paati, _, arjun, _, group = family
    for name in ("LANGSMITH_TRACING", "LANGCHAIN_TRACING_V2"):
        monkeypatch.setenv(name, "true")
    monkeypatch.setenv("LANGSMITH_API_KEY", "made-up")
    sent = []
    monkeypatch.setattr(httpx.Client, "send", lambda *a, **k: sent.append(a))
    from langsmith import Client

    monkeypatch.setattr(Client, "create_run", lambda *a, **k: sent.append(a))
    tell(paati, group, SEWING)
    reads()
    with db.read() as conn:
        graph = Graph(conn, arjun.id, group["id"])
    asyncio.run(agent.run(agent.Asker(graph, ai.Ctx("ask")), "Who brought the machine?"))
    assert not sent


@pytest.mark.parametrize("which", ["family", "family2"])
def test_the_invented_families_are_consistent(which):
    root = Path(__file__).resolve().parents[3]
    sys.path.insert(0, str(root / "eval" / "ask"))
    made = importlib.import_module(which)

    ids = {e[0] for e in made.ECHOES}
    assert len(ids) == len(made.ECHOES) and {e[1] for e in made.ECHOES} <= set(made.MEMBERS)
    told = {e[0]: e[3].casefold() for e in made.ECHOES}
    for id, hops, _, needs, accept in made.QUESTIONS:
        assert set(needs) <= ids and len(needs) == hops, id
        everything = " ".join([told[n] for n in needs] + list(made.MEMBERS.values())).casefold()
        for group in accept:
            assert any(one.casefold() in everything for one in group), (id, group)


# --- by voice, and about a photo ------------------------------------------------------------


def picture() -> dict:
    out = io.BytesIO()
    Image.new("RGB", (40, 30), "brown").save(out, "PNG")
    return {"file": ("photo.png", out.getvalue(), "image/png")}


def test_a_spoken_question_is_written_down_and_not_kept(family, reads):
    paati, _, arjun, other, group = family
    tell(paati, group, SEWING)
    reads()
    clip = {"audio": ("question.wav", wav(), "audio/wav")}
    path = f"/api/groups/{group['id']}/ask/heard"
    said = arjun.client.post(path, files=clip)
    assert said.status_code == 200 and said.json()["text"] and said.json()["source"] == "fake"
    assert not rows("SELECT * FROM ask_turn")  # it is asked by a second call
    assert other.client.post(path, files=clip).status_code == 404
    assert arjun.client.post(path, files={"audio": ("x", b"no sound")}).status_code == 400


def test_the_familys_names_help_it_hear(live):
    live.text = "Where is Meenakshi?"
    heard = asyncio.run(ask.hear(wav(), ["Meenakshi", "Meenakshi", "x" * 65], ai.Ctx("ask")))
    assert heard.value == "Where is Meenakshi?"
    sent = live.raw_at("/speech-to-text")
    assert b"unknown" in sent and sent.count(b"Meenakshi") == 1 and b"xxxx" not in sent


def test_names_from_a_private_echo_are_not_sent(family, reads, monkeypatch):
    paati, _, arjun, _, group = family
    tell(paati, group, "I hid it at Kanchipuram.", "private")
    tell(paati, group, "We lived in Madurai.")
    reads()
    sent = []

    async def hear(audio, names, ctx):
        sent.extend(names)
        return ai.AiResult("Where?", "sarvam")

    monkeypatch.setattr(ask, "hear", hear)
    clip = {"audio": ("question.wav", wav(), "audio/wav")}
    arjun.client.post(f"/api/groups/{group['id']}/ask/heard", files=clip)
    assert "Madurai" in sent and "Kanchipuram" not in sent


def test_only_the_asker_can_hear_an_answer_and_only_while_it_stands(family, reads, monkeypatch):
    paati, _, arjun, _, group = family
    id = tell(paati, group, SEWING)
    reads()
    thread = asked(arjun, group, "Who brought the sewing machine?")
    path = f"/api/ask/{thread['id']}/{thread['turns'][0]['id']}/audio"
    assert arjun.client.get(path).status_code == 404  # no voice without a key

    async def say(text, lang, ctx):
        return ai.AiResult(f"{lang}:{text}".encode(), "sarvam")

    monkeypatch.setattr(ask, "say", say)
    said = arjun.client.get(path)
    assert said.status_code == 200 and said.content.startswith(b"en:")
    assert said.headers["cache-control"] == "no-store"
    assert paati.client.get(path).status_code == 404
    paati.client.patch(f"/api/memories/{id}", json={"visibility": "private"})
    assert arjun.client.get(path).status_code == 404


def test_the_voice_fits_the_letters():
    assert ask.tongue("மதுரையில்", "en", "en") == "ta"
    assert ask.tongue("In Madurai", "ta") == "en"
    assert ask.tongue("मदुरै में", "mr", "hi") == "mr" and ask.tongue("मदुरै में", "ta") == "hi"
    assert ask.tongue("ମଦୁରାଇ", "en") == "od" and ask.tongue("1968", "en") == ""


def test_a_photo_is_looked_at_and_not_kept(family, reads, tmp_path):
    paati, _, arjun, other, group = family
    tell(paati, group, SEWING)
    reads()
    path = f"/api/groups/{group['id']}/ask/photo"
    before = {p for p in config.settings().data.rglob("*") if p.is_file()}
    data = {"question": "Who brought the sewing machine?"}
    turn = arjun.client.post(path, data=data, files=picture()).json()["turns"][0]
    assert turn["photo"] == "a sample photo" and turn["state"] == "found"
    after = {p for p in config.settings().data.rglob("*") if p.is_file()}
    assert {p for p in after - before if not p.name.startswith("koodu.db")} == set()
    assert other.client.post(path, data=data, files=picture()).status_code == 404
    bad = {"file": ("x.png", b"not a picture", "image/png")}
    assert arjun.client.post(path, data=data, files=bad).status_code == 400


def test_what_the_photo_shows_leads_the_search(live):
    graph = small(("m", "Raman brought a sewing machine.", "group"))
    says(
        live,
        '{"shows": "An old black sewing machine.", "things": ["sewing machine", 7, ""]}',
        {"question": "Who had a sewing machine?", "searches": ["sewing machine"]},
        {"do": "answer", "who": 0, "words": ""},
        {"known": True, "answer": "Raman brought one.", "from": [1]},
    )
    seen = asyncio.run(ask.look(b"webp", ai.Ctx("ask"))).value
    assert seen == {"shows": "An old black sewing machine.", "things": ["sewing machine"]}
    asker = agent.Asker(graph, ai.Ctx("ask", "me"), photo=seen)
    out = asyncio.run(agent.run(asker, "What is this?"))
    assert out.state == "found" and out.cited == ["m"]
    chats = live.at("/v2/chat/completions")
    assert "data:image/webp" in json.dumps(chats[0])
    assert all("sewing machine" in json.dumps(c) for c in chats[1:])
    assert "data:image" not in json.dumps(chats[1:])


# --- the story keeper -----------------------------------------------------------------------

RING = "Who made the gold ring?"


def wondered(user, group, question=RING) -> tuple[str, str]:
    """A question nobody has told the answer to: (conversation, turn)."""
    thread = asked(user, group, question)
    assert thread["turns"][0]["state"] == "none"
    return thread["id"], thread["turns"][0]["id"]


def send(user, group, to, text=RING, turn=None):
    body = {"to": to.id, "text": text, "turn": turn}
    return user.client.post(f"/api/groups/{group['id']}/requests", json=body)


def waits(user) -> list[str]:
    return [one["text"] for one in user.client.get("/api/requests").json()]


def test_a_draft_goes_to_nobody_until_it_is_sent(family, reads):
    paati, appa, arjun, other, group = family
    tell(paati, group, SEWING)
    reads()
    thread, turn = wondered(arjun, group)
    path = f"/api/ask/{thread}/{turn}/keeper"
    draft = arjun.client.post(path).json()
    assert {one["id"] for one in draft["people"]} == {paati.id, appa.id}
    assert draft["to"] == paati.id and draft["text"] == RING and draft["source"] == "fake"
    assert arjun.client.post(f"{path}?to={appa.id}").json()["to"] == appa.id
    assert arjun.client.post(f"{path}?to={other.id}").status_code == 404
    assert paati.client.post(path).status_code == 404
    assert waits(paati) == waits(appa) == []


def test_a_question_reaches_one_person_and_its_echo_comes_back(family, reads):
    paati, appa, arjun, other, group = family
    tell(paati, group, SEWING)
    reads()
    thread, turn = wondered(arjun, group)
    id = send(arjun, group, paati, turn=turn).json()["id"]
    assert send(arjun, group, paati, turn=turn).json()["id"] == id  # pressed twice
    assert waits(paati) == [RING] and waits(appa) == waits(arjun) == []
    heard = paati.client.get(f"/api/words/request/{id}?lang=ta")
    assert heard.status_code == 200 and heard.json()["original"] == RING
    for user in (appa, other):
        assert user.client.get(f"/api/words/request/{id}?lang=ta").status_code == 404
        assert user.client.delete(f"/api/requests/{id}").status_code == 404

    echo = tell(paati, group, "The goldsmith Mani made it.", question=RING)
    assert waits(paati) == []
    again = arjun.client.get(f"/api/ask/{thread}").json()["turns"][0]
    assert again["sent"][0]["to"]["id"] == paati.id and again["sent"][0]["echo"]["id"] == echo
    paati.client.delete(f"/api/memories/{echo}")
    assert waits(paati) == []  # it does not come back
    assert arjun.client.get(f"/api/ask/{thread}").json()["turns"][0]["sent"][0]["echo"] is None


def test_the_asker_cannot_tell_a_question_set_aside_from_one_that_waits(family, reads):
    """Nor from one answered with an echo that is not for them."""
    paati, appa, arjun, _, group = family
    tell(paati, group, SEWING)
    reads()
    thread, turn = wondered(arjun, group)

    def looks() -> dict:
        found = arjun.client.get(f"/api/ask/{thread}").json()
        assert arjun.client.get("/api/requests").json() == []
        return found

    first = send(arjun, group, paati, turn=turn).json()["id"]
    second = send(arjun, group, appa, turn=turn).json()["id"]
    before = looks()
    assert paati.client.delete(f"/api/requests/{first}").status_code == 204
    assert waits(paati) == [] and looks() == before
    tell(appa, group, "I will not say.", "private", question=RING)
    assert waits(appa) == [] and looks() == before
    # Sending it again looks the same too, and does not press them.
    assert send(arjun, group, paati, turn=turn).json()["id"] == first and waits(paati) == []
    assert send(arjun, group, appa, turn=turn).json()["id"] == second and waits(appa) == []


def test_questions_go_only_to_people_you_share_the_courtyard_with(family, reads):
    paati, appa, arjun, other, group = family
    tell(paati, group, SEWING)
    reads()
    thread, turn = wondered(arjun, group)
    assert send(arjun, group, other).status_code == 404
    assert send(arjun, group, arjun).status_code == 404
    assert send(other, group, paati).status_code == 404
    assert send(appa, group, paati, turn=turn).status_code == 404  # not Appa's question
    assert send(arjun, group, paati, "   ").status_code == 400
    assert send(arjun, group, paati, turn=turn).status_code == 201
    assert paati.client.post("/api/blocks", json={"user_id": arjun.id}).status_code < 300
    assert waits(paati) == [] and send(arjun, group, paati, "Then?").status_code == 404
    assert arjun.client.get(f"/api/ask/{thread}").json()["turns"][0]["sent"] == []


def test_nobody_is_buried_in_questions(family):
    paati, _, arjun, _, group = family
    for n in range(10):
        assert send(arjun, group, paati, f"Question {n}?").status_code == 201
    assert send(arjun, group, paati, "One more?").status_code == 429
    assert waits(paati) == ["Question 0?", "Question 1?", "Question 2?"]
    first = paati.client.get("/api/requests").json()[0]["id"]
    paati.client.delete(f"/api/requests/{first}")
    assert waits(paati) == ["Question 1?", "Question 2?", "Question 3?"]


def test_the_model_only_picks_a_number_and_words(live):
    people = [
        {"n": 1, "name": "Paati", "writes": "Tamil", "told": ["Paati lived in Madurai"]},
        {"n": 2, "name": "Appa", "writes": "English", "told": []},
    ]

    def keep(reply):
        says(live, reply)
        return asyncio.run(ask.keeper(RING, [], "Arjun", "English", people, ai.Ctx("ask", "me")))

    good = keep({"who": 1, "why": "Paati told of Madurai.", "question": "மோதிரம் யார் செய்தார்?"})
    assert good.value == {
        "who": 1,
        "why": "Paati told of Madurai.",
        "text": "மோதிரம் யார் செய்தார்?",
    }
    for bad in (3, 0, True, "1"):
        assert keep({"who": bad, "why": "", "question": "Who?"}).value is None
    assert keep({"who": 2, "why": "", "question": "See http://x.example"}).value is None
    assert keep({"who": 2, "why": "", "question": ""}).value is None


# --- quick answers, and many people at once ---------------------------------------------------

PLAN = {"question": "Who had a sewing machine?", "searches": ["sewing machine"]}
SAID = {"known": True, "answer": "Raman brought one.", "missing": "", "from": [1]}


def answers(live, graph, *said, question="Who had a sewing machine?"):
    """The plan and the first answer are asked for side by side, so they are told apart by
    what they ask."""
    left = list(said)

    def chat(body):
        plan = "`searches`" in body["messages"][0]["content"]
        reply = PLAN if plan else left.pop(0) if len(left) > 1 else left[0]
        live.text = json.dumps(reply, ensure_ascii=False)
        return usual(body)

    usual = type(live)._chat.__get__(live)
    live._chat = chat
    asker = agent.Asker(graph, ai.Ctx("ask", "me"))
    return asyncio.run(agent.run(asker, question))


def test_the_closest_echoes_answer_at_once_when_they_can(live):
    graph = small(("m", "Raman brought a sewing machine.", "group"))
    out = answers(live, graph, SAID)
    assert out.state == "found" and out.cited == ["m"]
    assert len(live.at("/v2/chat/completions")) == 2  # the plan, and the answer


def test_a_part_of_an_answer_sends_it_on_to_the_map(live):
    graph = small(("m", "Raman brought a sewing machine.", "group"))
    part = SAID | {"missing": "where it is now"}
    done = {"do": "answer", "who": 0, "words": ""}
    out = answers(live, graph, part, done, SAID | {"answer": "Raman brought one from Salem."})
    assert out.answer == "Raman brought one from Salem."
    # When the map adds nothing, the part is still worth telling.
    out = answers(live, graph, part, done, {"known": False, "answer": "", "from": []})
    assert out.state == "found" and out.answer == "Raman brought one."


def test_the_check_knows_who_is_who(live):
    small(("m", "Raman brought a sewing machine.", "group"))
    raman = {"name": "Raman", "latin": "Raman", "kind": "person", "kin": "brother"}
    says(live, {"names": [raman], "facts": []})
    asyncio.run(index.read_all())
    with db.read() as conn:
        graph = Graph(conn, "me", "g")
    answers(live, graph, SAID)
    people = live.at("/v2/systemone")[0]["state"]["people"]
    assert "Raman" in [one["name"] for one in people]
    assert all(set(one) == {"name", "also"} for one in people)
    assert "அப்பா" in words.also_called("Appa Suresh") and not words.also_called("Suresh")


def test_a_refusal_for_asking_too_often_is_waited_out(live, monkeypatch):
    waited = []

    async def sleep(seconds):
        waited.append(seconds)
        if len(waited) == 2:
            live.fail = None

    monkeypatch.setattr(client.asyncio, "sleep", sleep)
    live.fail = 429
    assert asyncio.run(ask.embed(["one"], True, ai.Ctx("ask"))).source == "sarvam"
    assert len(waited) == 2
    live.fail = 503  # it may have been billed: not sent again
    assert asyncio.run(ask.embed(["one"], True, ai.Ctx("ask"))).value is None
    assert len(waited) == 2


def test_reading_echoes_lets_questions_go_first(family, monkeypatch):
    paati, _, _, _, group = family
    tell(paati, group, SEWING)
    slept = []

    async def sleep(seconds):
        slept.append(seconds)
        agent.answering = 0

    monkeypatch.setattr(index.asyncio, "sleep", sleep)
    monkeypatch.setattr(agent, "answering", 1)
    asyncio.run(index.read_all())
    assert len(slept) == 1 and see(paati, group)["waiting"] == 0


# --- may Koodu read my echoes? -------------------------------------------------------------


def test_nothing_is_read_before_its_teller_says_yes(make_user, make_group, reads):
    paati, arjun = make_user("Lakshmi"), make_user("Arjun")
    group = make_group(paati, members=[arjun])
    agree(arjun)
    assert paati.client.get("/api/reading").json() == {"yes": None}
    first = tell(paati, group, SEWING)
    tell(arjun, group, "It still works.", reply_to=first)
    reads()
    assert [r["memory_id"] for r in rows("SELECT memory_id FROM ask_done")] != [first]
    assert not rows("SELECT 1 FROM ask_vector WHERE memory_id = ?", first)
    # Nor is anyone told that there is an echo which Koodu may not read, or whose it is.
    seen = see(arjun, group)
    assert seen["waiting"] == 0 and "Madurai" not in names(arjun, group)
    turn = asked(arjun, group, "Who brought a sewing machine?")["turns"][0]
    assert turn["state"] == "none" and not turn["echoes"]
    assert "Raman" not in json.dumps(turn)

    agree(paati, False)
    reads()
    assert not rows("SELECT 1 FROM ask_vector WHERE memory_id = ?", first)
    agree(paati)
    reads()
    assert "Madurai" in names(arjun, group)


def test_a_yes_taken_back_takes_everything_back(family, reads):
    paati, appa, arjun, _, group = family
    first = tell(paati, group, SEWING)
    tell(appa, group, "We went to Salem.")
    reads()
    question = "Who brought a sewing machine?"
    thread = asked(arjun, group, question)
    assert thread["turns"][0]["state"] == "found"
    agree(paati, False)
    assert "Madurai" not in names(arjun, group) and "Madurai" not in names(paati, group)
    assert "Salem" in names(arjun, group)  # another person's stays
    turn = arjun.client.get(f"/api/ask/{thread['id']}").json()["turns"][0]
    assert turn["state"] == "gone" and turn["answer"] == ""
    for table in ("ask_fact", "ask_mention", "ask_vector"):
        assert not rows(f"SELECT 1 FROM {table} WHERE memory_id = ?", first)
    left = " ".join(r["key"] + r["name"] for r in rows("SELECT key, name FROM ask_entity"))
    assert "madurai" not in left.lower() and "raman" not in left.lower()
    # The echo itself is as it was.
    assert arjun.client.get(f"/api/memories/{first}").status_code == 200
    agree(paati)
    reads()
    assert "Madurai" in names(arjun, group)


def test_a_no_while_an_echo_is_being_read_drops_what_was_found(family, monkeypatch):
    paati, _, arjun, _, group = family
    tell(paati, group, SEWING)
    real = ask.facts

    async def slow(*args, **more):
        found = await real(*args, **more)
        agree(paati, False)
        return found

    monkeypatch.setattr(ask, "facts", slow)
    asyncio.run(index.read_all())
    assert not rows("SELECT 1 FROM ask_vector") and "Madurai" not in names(arjun, group)


def test_an_echo_told_for_a_question_reaches_the_asker_without_a_yes(family, reads):
    """Koodu may not read it, but the person it was told to may."""
    paati, _, arjun, _, group = family
    agree(paati, False)
    thread = asked(arjun, group, "Who painted the door?")
    turn = thread["turns"][0]
    body = {"to": paati.id, "text": "Who painted the door?", "turn": turn["id"]}
    assert arjun.client.post(f"/api/groups/{group['id']}/requests", json=body).status_code == 201
    tell(paati, group, "Selvam painted it blue.", question="Who painted the door?")
    reads()
    sent = arjun.client.get(f"/api/ask/{thread['id']}").json()["turns"][0]["sent"]
    assert sent[0]["echo"]["words"] == "Selvam painted it blue."

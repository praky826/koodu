"""Names heard right, quests in the family's language, and a week that says how it went."""

import asyncio

from koodu import ai, db
from koodu.ai import make
from koodu.languages import in_script


def test_only_names_in_the_script_of_the_words_are_sent():
    names = ["Arjun", "அர்ஜுன்", "Arjun", "", "x" * 80]
    assert ai.spellings(names, "en") == ["Arjun", "x" * 64]
    assert ai.spellings(names, "ta") == ["அர்ஜுன்"]
    assert len(ai.spellings([f"n{n}" for n in range(90)], "en")) == 50


def test_a_recording_of_half_a_minute_goes_to_a_job():
    assert make.DICTATE_CLIP_S < 30


def test_a_quest_is_asked_for_in_the_language_most_of_them_read(make_user, make_group, monkeypatch):
    asha, ravi, meena = make_user("Asha"), make_user("Ravi"), make_user("Meena")
    group = make_group(asha, members=[ravi, meena])
    with db.write() as conn:
        conn.execute("UPDATE app_user SET lang = 'ta' WHERE id IN (?, ?)", (ravi.id, meena.id))
    asked = []

    async def quest(about, avoid, ctx, lang="en"):
        asked.append(lang)
        made = {"title": "T", "body": "B", "why": "", "steps": ["one two"], "minutes": 5}
        return ai.AiResult(made | {"action": "done", "lang": lang}, "sarvam")

    monkeypatch.setattr(make, "quest", quest)
    found = asha.client.get(f"/api/groups/{group['id']}/quest").json()
    assert asked == ["ta"] and found["lang"] == "ta"


def test_a_sample_quest_reads_in_the_readers_language(make_user, make_group, monkeypatch):
    monkeypatch.setattr(ai, "sample_words", lambda text, lang: f"{lang}:{text}")
    asha = make_user("Asha")
    group = make_group(asha)
    english = asha.client.get(f"/api/groups/{group['id']}/quest").json()
    assert english["lang"] == "en"
    asha.client.patch("/api/me", json={"lang": "hi"})
    hindi = asha.client.get(f"/api/groups/{group['id']}/quest").json()
    assert hindi["lang"] == "hi" and hindi["title"] == f"hi:{english['title']}"
    assert hindi["steps"] == [f"hi:{step}" for step in english["steps"]]


def test_hindi_in_latin_letters_is_not_taken_for_hindi():
    assert not in_script("Cricket ka ek pal yaad kijiye", "hi")
    assert in_script("क्रिकेट का एक पल याद कीजिए, WhatsApp पर", "hi")
    assert in_script("One good thing", "en") and not in_script("एक अच्छी बात", "en")


def test_the_samples_are_quests_in_english():
    made = asyncio.run(make.quest({"type": "family"}, [], ai.Ctx("quest"), "ta"))
    assert made.source == "fake" and made.value.get("lang", "en") == "en"


def test_the_week_says_how_the_plant_stood_and_how_often_people_talked(make_user, new_client):
    client = new_client()
    client.post("/api/demo/start")
    groups = client.get("/api/groups").json()
    family = next(g for g in groups if g["has_elder"])
    slides = client.get(f"/api/groups/{family['id']}/wrap-story").json()["slides"]
    grew = next(s for s in slides if s["type"] == "grew")
    assert grew["to_day"] >= grew["from_day"] >= 0
    assert isinstance(grew["talked"], int)

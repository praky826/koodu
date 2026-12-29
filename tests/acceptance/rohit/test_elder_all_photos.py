"""The grandparent's news looks at every photo, not only a few."""

import asyncio
from dataclasses import replace

import pytest
from koodu import ai, config, db
from koodu.features.elder import news
from test_moments import share


def photo(n: int, name: str, caption: str) -> dict:
    return {"id": str(n), "name": name, "caption": caption, "description": "", "file": ""}


def told(photos, monkeypatch) -> tuple[list[dict], str]:
    seen = []
    real = ai.news

    async def keep(facts, lang, ctx):
        seen.extend(facts)
        return await real(facts, lang, ctx)

    monkeypatch.setattr(ai, "news", keep)
    found = news.Found(upto=1, photos=photos)
    return seen, asyncio.run(news.script(found, "en", ai.Ctx("elder")))


def test_the_script_writer_gets_every_photo(monkeypatch):
    photos = [photo(n, "Amma", "Puppy") for n in range(100)]
    photos.insert(40, photo(100, "Appa", "New t-shirt"))
    facts, _ = told(photos, monkeypatch)
    assert len(facts) == 101
    assert [f["caption"] for f in facts].count("New t-shirt") == 1


@pytest.mark.parametrize("looks", [True, False])
def test_a_scene_is_looked_at_only_when_that_is_on(looks, settings, make_user, make_group):
    amma = make_user("Amma")
    family = make_group(amma)
    config.use(replace(settings, elder_sees_scenes=looks))
    first = share(amma, [family], "one", caption="Finally here").json()
    share(amma, [family], "two")

    def told_now():
        with db.read() as conn:
            found = news.collect(conn, family["id"], 0)
        return asyncio.run(news.script(found, "en", ai.Ctx("elder")))

    def kept():
        with db.read() as conn:
            return conn.execute("SELECT COUNT(*) FROM moment_look").fetchone()[0]

    said = told_now()
    if looks:
        assert "Amma shared a photo of a sample photo, and wrote: Finally here." in said
        assert "Amma shared a photo of a sample photo." in said
        assert kept() == 2 and told_now() == said
        assert amma.client.delete(f"/api/moments/{first['id']}").status_code < 300
        assert kept() == 1  # what was seen goes with the photo
    else:
        assert "Amma shared a photo: Finally here. Amma shared a photo." in said
        assert "sample" not in said and kept() == 0


def test_the_plain_backup_stays_short(monkeypatch):
    photos = [photo(n, "Amma", f"Number {n}") for n in range(100)]
    _, said = told(photos, monkeypatch)
    assert "Number 99" in said and "Number 0." not in said
    assert "94 more" in said


def test_a_script_that_fails_the_check_is_written_once_more(monkeypatch):
    scripts = ["INVENTED", "Amma shared Dosa."]

    async def write(*_):
        return ai.AiResult(scripts.pop(0), "sarvam")

    monkeypatch.setattr(ai, "news", write)
    found = news.Found(upto=1, photos=[photo(1, "Amma", "Dosa")])
    said = asyncio.run(news.script(found, "en", ai.Ctx("elder")))
    assert said.startswith("Amma shared Dosa. ") and not scripts

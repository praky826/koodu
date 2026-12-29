"""The grandparent's news looks at every photo, not only a few."""

import asyncio

from koodu import ai
from koodu.features.elder import news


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

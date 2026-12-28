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


def test_no_english_caption_inside_another_language(monkeypatch):
    """When the written news does not pass its check, the plain one is read in their language."""

    async def no(*_args):
        return ai.AiResult(False, "sarvam")

    async def translated(text, source, target, feature, ctx):
        assert (source, target) == ("en", "hi")
        return ai.AiResult("छत पर पतंग", "sarvam")

    monkeypatch.setattr(ai, "faithful", no)
    monkeypatch.setattr(ai, "translate", translated)
    photos = [photo(1, "Meena", "Kites on the terrace"), photo(2, "Ravi", "छत पर चाय")]
    found = news.Found(upto=1, photos=photos)
    said = asyncio.run(news.script(found, "hi", ai.Ctx("elder")))
    assert "छत पर पतंग" in said and "छत पर चाय" in said and "Kites" not in said

"""Photos of the team's own in the demo: from the server's private folder, never the repository."""

import io
import json

import pytest
from koodu import config
from PIL import Image


@pytest.fixture
def folder():
    path = config.settings().data / "demo-media"
    path.mkdir(exist_ok=True)
    yield path
    for file in path.iterdir():
        file.unlink()
    path.rmdir()


def put(folder, name, colour):
    out = io.BytesIO()
    Image.new("RGB", (40, 30), colour).save(out, "WEBP")
    (folder / f"{name}.webp").write_bytes(out.getvalue())


def visit(new_client):
    client = new_client()
    assert client.post("/api/demo/start").status_code == 200
    g = next(x["id"] for x in client.get("/api/groups").json() if x["name"] == "Namma Veedu")
    return client, g, client.get(f"/api/groups/{g}/moments").json()


SCENE = {"group": "family", "by": "amma", "picture": "ours", "hours": 3, "caption": "Ours"}


def test_a_photo_takes_the_place_of_a_drawing(new_client, folder):
    put(folder, "ours", "red")
    game = {"replaces": "oldhouse", "picture": "ours", "answer": "The studio", "story": "Still."}
    text = {"scenes": [SCENE | {"replaces": "dosa"}], "games": [game]}
    (folder / "media.json").write_text(json.dumps(text))
    client, g, scenes = visit(new_client)
    captions = [one["caption"] for one in scenes]
    assert "Ours" in captions and "My dosa became a map" not in captions
    ours = next(one for one in scenes if one["caption"] == "Ours")
    assert ours["replies"] == 2
    assert Image.open(io.BytesIO(client.get(ours["image_url"]).content)).size == (40, 30)
    [play] = client.get(f"/api/groups/{g}/games").json()
    shown = client.get(f"/api/games/{play['id']}/image").content
    assert Image.open(io.BytesIO(shown)).size == (40, 30)


@pytest.mark.parametrize(
    "text",
    [
        "not json",
        "[]",
        json.dumps({"scenes": [SCENE | {"picture": "missing"}]}),
        json.dumps({"scenes": [SCENE | {"picture": "../koodu"}]}),
        json.dumps({"scenes": [SCENE | {"by": "nobody"}]}),
        json.dumps({"scenes": [SCENE | {"hours": "3"}], "games": [7]}),
    ],
)
def test_a_mistake_there_leaves_the_drawings(new_client, folder, text):
    put(folder, "ours", "red")
    (folder / "media.json").write_text(text)
    captions = [one["caption"] for one in visit(new_client)[2]]
    assert "My dosa became a map" in captions and "Ours" not in captions

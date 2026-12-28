"""After render.py: where each plant ends, and the greenery behind.

    python finish.py [--backdrops]      (needs Pillow)

Reads and writes web/public/plants.

The backdrops are made only from our own renders. bounds.json holds, as parts of the picture:
`foot`, `top` and `half` (lowest and highest point and half width on each of the 30 days,
with room for the flowers of a week together).
"""

import argparse
import json
import random
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / "web"
PLANTS = ROOT / "public" / "plants"
SPECIES = ("tulsi", "pothos", "spider", "prayer", "peperomia", "hibiscus")
SIZE = (1200, 1200)
MOODS = {  # top, middle, bottom, light, how strong the leaves are
    "night": ((9, 20, 15), (22, 46, 34), (13, 24, 19), (150, 205, 140), 0.55),
    "dawn": ((22, 52, 42), (92, 128, 92), (24, 48, 37), (255, 222, 160), 0.72),
}


def backdrop(name, top, middle, bottom, light, strength):
    w, h = SIZE
    image = Image.new("RGB", SIZE)
    draw = ImageDraw.Draw(image)
    for y in range(h):
        k = y / h
        a, b, x = (top, middle, k / 0.45) if k < 0.45 else (middle, bottom, (k - 0.45) / 0.55)
        draw.line((0, y, w, y), tuple(round(p + (q - p) * x) for p, q in zip(a, b, strict=False)))
    pick = random.Random(7)
    leaves = Image.new("RGBA", SIZE)
    for i in range(26):
        plant = Image.open(
            PLANTS / pick.choice(("pothos", "tulsi", "peperomia", "prayer")) / "stage-3.webp"
        )
        size = pick.randint(700, 1300)
        plant = plant.convert("RGBA").crop((90, 60, 640, 520)).resize((size, round(size * 0.84)))
        plant = plant.rotate(pick.randint(0, 359), expand=True)
        # Thick at the sides and above, open where the plant stands.
        x = pick.choice((pick.randint(-150, 230), pick.randint(970, 1350)))
        if i % 4 == 0:
            x = pick.randint(0, w)
        y = pick.randint(-150, 260) if i % 4 == 0 else pick.randint(-100, 900)
        leaves.alpha_composite(plant, (max(0, x - plant.width // 2), max(0, y - plant.height // 2)))
    leaves = leaves.filter(ImageFilter.GaussianBlur(26))
    leaves.putalpha(leaves.getchannel("A").point(lambda v: int(v * strength)))
    image.paste(leaves, (0, 0), leaves)
    glow = Image.new("RGB", SIZE)
    draw = ImageDraw.Draw(glow)
    draw.ellipse((w * 0.22, h * 0.12, w * 0.78, h * 0.68), fill=tuple(c // 3 for c in light))
    for _ in range(16):  # light between the leaves
        r, x, y = pick.randint(14, 44), pick.randint(0, w), pick.randint(0, 620)
        draw.ellipse((x - r, y - r, x + r, y + r), fill=tuple(c // 2 for c in light))
    glow = ImageChops.add(
        glow.filter(ImageFilter.GaussianBlur(120)),
        Image.eval(glow.filter(ImageFilter.GaussianBlur(9)), lambda v: v // 6),
    )
    image = ImageEnhance.Color(ImageChops.screen(image, glow)).enhance(0.92)
    image.save(PLANTS / f"backdrop-{name}.webp", "WEBP", quality=78, method=6)


def bounds():
    out = {}
    for name in SPECIES:
        boxes = []
        for day in range(1, 31):
            files = [
                PLANTS / name / f"{kind}day-{day:02}.webp"
                for kind in ("", "bloom-", "quiet-", "long-")
            ]
            seen = [
                Image.open(f).getchannel("A").point(lambda v: 255 * (v > 24)).getbbox()
                for f in files
                if f.exists()
            ]
            boxes.append([pick(b[i] for b in seen) for i, pick in enumerate((min, min, max, max))])
        out[name] = {
            "foot": [round(b[3] / 900, 3) for b in boxes],
            "top": [round(b[1] / 900, 3) for b in boxes],
            "half": [round(max(360 - b[0], b[2] - 360) / 720, 3) for b in boxes],
        }
    (ROOT / "src" / "ui" / "plant" / "bounds.json").write_text(json.dumps(out) + "\n")


if __name__ == "__main__":
    ask = argparse.ArgumentParser()
    ask.add_argument("--backdrops", action="store_true")
    want = ask.parse_args()
    bounds()
    if want.backdrops:
        for mood, look in MOODS.items():
            backdrop(mood, *look)

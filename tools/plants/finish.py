"""After render.py: leaves apart from their pots, where each plant ends, and the greenery behind.

    python finish.py [--layers MASKS] [--backdrops]      (needs Pillow and numpy)

Reads and writes web/public/plants.

`--layers` takes the folder that `render.py --masks --out MASKS` filled. The backdrops are made
only from our own renders. bounds.json holds, as parts of the picture:
`foot` (the lowest point), `top` and `half` (highest point and half width on each of the 30 days,
with room for the flowers of a week together).
"""

import argparse
import json
import random
from pathlib import Path

import numpy as np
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


def blur(values, radius):
    """The mean of what is around each point, twice over, so that no square shows."""
    for axis in (0, 1, 0, 1):
        edge = [(0, 0)] * 3
        edge[axis] = (radius + 1, radius)
        total = np.cumsum(np.pad(values, edge), axis)
        size = values.shape[axis]
        last = np.arange(size) + 2 * radius + 1
        values = (np.take(total, last, axis) - np.take(total, np.arange(size), axis)) / (
            2 * radius + 1
        )
    return values


def small(values, size):
    parts = [Image.fromarray(v.astype(np.float32)) for v in np.moveaxis(values, 2, 0)]
    return np.stack([np.asarray(p.resize(size, Image.BILINEAR)) for p in parts], 2)


def layers(name, masks):
    """Takes each picture apart, so that a leaf can move and its pot cannot.

    `masks` is what `render.py --masks` made. plant/ holds the leaves and pot/ the pot with the
    shadow that falls on it, also where a leaf hides it. One over the other is the picture.
    """
    home = PLANTS / name
    bare = np.asarray(Image.open(home / "day-01.webp").convert("RGBA")) / 255.0
    for file in sorted(Path(masks).rglob("*.webp")):
        shot = file.relative_to(masks)
        day = Image.open(home / shot).convert("RGBA")
        mask = Image.open(file).convert("L").resize(day.size, Image.LANCZOS)
        day = np.asarray(day) / 255.0
        wide = np.asarray(mask.filter(ImageFilter.MaxFilter(5)))[..., None] > 5
        k = np.clip((np.asarray(mask)[..., None] / 255.0 - 0.02) / 0.48, 0, 1)
        leaves = np.concatenate([day[..., :3], day[..., 3:] * k * k * (3 - 2 * k)], 2)
        # How dark the shadow is under a leaf is guessed from the pot around it. A shadow is
        # soft, so a quarter of the size is enough.
        shade = day[..., :3] / np.maximum(bare[..., :3], 0.02)
        sure = (~wide & (bare[..., 3:] > 0.95)).astype(float)
        full = (day.shape[1], day.shape[0])
        quarter = (full[0] // 4, full[1] // 4)
        shade, sure = small(shade * sure, quarter), small(sure, quarter)
        under, known = np.ones_like(shade), np.zeros_like(sure)
        for radius in (60, 30, 15, 8, 4, 2, 1):  # near beats far
            weight = blur(sure, radius)
            seen = np.clip(weight / (0.25 if radius < 60 else 1e-3), 0, 1)
            under += (blur(shade, radius) / np.maximum(weight, 1e-4) - under) * seen
            known = np.maximum(known, seen)
        under = small(1 + (np.clip(under, 0, 1.3) - 1) * known, full)
        colour = np.where(wide, np.clip(bare[..., :3] * under, 0, 1), day[..., :3])
        pot = np.concatenate([colour, bare[..., 3:]], 2)
        for part, values in (("plant", leaves), ("pot", pot)):
            out = home / part / shot
            out.parent.mkdir(parents=True, exist_ok=True)
            image = Image.fromarray(np.round(values * 255).astype(np.uint8), "RGBA")
            image.save(out, "WEBP", quality=82, method=4)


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
            "foot": round(max(b[3] for b in boxes) / 900, 3),
            "top": [round(b[1] / 900, 3) for b in boxes],
            "half": [round(max(360 - b[0], b[2] - 360) / 720, 3) for b in boxes],
        }
    (ROOT / "src" / "ui" / "plant" / "bounds.json").write_text(json.dumps(out) + "\n")


if __name__ == "__main__":
    ask = argparse.ArgumentParser()
    ask.add_argument("--layers", type=Path, metavar="MASKS")
    ask.add_argument("--backdrops", action="store_true")
    want = ask.parse_args()
    if want.layers:
        for name in SPECIES:
            layers(name, want.layers / name / "mask")
    bounds()
    if want.backdrops:
        for mood, look in MOODS.items():
            backdrop(mood, *look)

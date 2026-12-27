"""Puts the click-through demo into one file that opens by itself, offline:
koodu-interactive-flow-demo.html. It is not part of the app and talks to nothing.

    uv run --no-project --python 3.13 --with pillow --with "fonttools[woff]" \\
        python tools/flow-demo/build.py
"""

import base64
import io
import json
import re
import tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

from fontTools import subset
from fontTools.ttLib import TTFont
from PIL import Image

HERE = Path(__file__).parent
ROOT = HERE.parents[1]
CACHE = Path(tempfile.gettempdir()) / "koodu-flow-demo"  # pictures already made small
OUT = ROOT / "koodu-interactive-flow-demo.html"
FONTS = ROOT / "web/node_modules/@fontsource-variable"
SPECIES = ("tulsi", "pothos", "spider", "prayer", "peperomia", "hibiscus")
PHOTOS = (
    *("dosa", "coffee", "diya", "terrace", "fan", "stove", "hibiscus", "rangoli", "maggi"),
    *("beach", "sunset", "kites", "oldhouse", "festival", "carrom", "train"),
)
# family name, file, subset of the letters in use, weights
TYPE = (
    ("Koodu Sans", "instrument-sans/files/instrument-sans-latin-wght-normal.woff2", "400 700"),
    ("Koodu Serif", "newsreader/files/newsreader-latin-opsz-normal.woff2", "200 800"),
    ("Koodu Tamil", "anek-tamil/files/anek-tamil-tamil-wght-normal.woff2", "100 800"),
    (
        "Koodu Hindi",
        "anek-devanagari/files/anek-devanagari-devanagari-wght-normal.woff2",
        "100 800",
    ),
    ("Koodu Kannada", "anek-kannada/files/anek-kannada-kannada-wght-normal.woff2", "100 800"),
)


def webp(path: Path, box: tuple[int, int], quality: int) -> str:
    seen = path.stat()
    name = path.relative_to(ROOT).as_posix().replace("/", "-")
    kept = CACHE / f"{name}-{seen.st_mtime_ns}-{seen.st_size}-{box[0]}-{quality}"
    if kept.exists():
        return kept.read_text()
    with Image.open(path) as image:
        image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
        image.thumbnail(box, Image.LANCZOS)
        out = io.BytesIO()
        image.save(out, "WEBP", quality=quality, method=6)
    data = base64.b64encode(out.getvalue()).decode()
    CACHE.mkdir(exist_ok=True)
    kept.write_text(data)
    return data


def one(job: tuple) -> str:
    return webp(*job)


def pictures() -> dict[str, str]:
    out = {}  # what to make, then all of it side by side
    plants = ROOT / "web/public/plants"
    for kind in SPECIES:
        for n in range(5):
            out[f"{kind}-{n}"] = (plants / kind / f"stage-{n}.webp", (480, 600), 74)
            for level in ("quiet", "sleeping") if n else ():
                file = plants / kind / f"dry-{n}" / f"{level}.webp"
                out[f"{kind}-{n}-{level}"] = (file, (480, 600), 70)
    out["night"] = (plants / "backdrop-night.webp", (1280, 1280), 66)
    out["dawn"] = (plants / "backdrop-dawn.webp", (1280, 1280), 66)
    for name in PHOTOS:
        out[f"photo-{name}"] = (ROOT / f"content/demo/{name}.webp", (820, 820), 74)
    for file in sorted((ROOT / "content/demo/people").glob("*.webp")):
        out[f"face-{file.stem}"] = (file, (176, 176), 78)
    with ProcessPoolExecutor() as pool:
        return dict(zip(out, pool.map(one, out.values()), strict=True))


def fonts(text: str) -> str:
    css = []
    for family, file, weight in TYPE:
        font = TTFont(FONTS / file)
        options = subset.Options(flavor="woff2", layout_features=["*"], notdef_outline=True)
        cut = subset.Subsetter(options)
        cut.populate(text=text + "".join(map(chr, range(32, 127))) + "–—‘’“”…·₹×")
        cut.subset(font)
        font.flavor = "woff2"
        out = io.BytesIO()
        font.save(out)
        data = base64.b64encode(out.getvalue()).decode()
        css.append(
            f"@font-face{{font-family:'{family}';font-weight:{weight};font-display:swap;"
            f"src:url(data:font/woff2;base64,{data}) format('woff2')}}"
        )
    return "\n".join(css)


def icons() -> dict[str, str]:
    """The app's own line icons."""
    source = (ROOT / "web/src/ui/icons.tsx").read_text(encoding="utf-8")
    found = re.findall(r"^  (\w+): icon\((.*)\),$", source, re.M)
    return {name: re.sub(r"</?>", "", shape) for name, shape in found}


def main() -> None:
    parts = ("data.js", "app.js", "screens.js", "story.js")
    js = "\n".join((HERE / f).read_text(encoding="utf-8") for f in parts)
    css = (HERE / "demo.css").read_text(encoding="utf-8")
    assets = json.dumps(pictures(), separators=(",", ":"))
    page = (HERE / "page.html").read_text(encoding="utf-8")
    for mark, value in (
        ("/*FONTS*/", fonts(js)),
        ("/*CSS*/", css),
        ("/*ICONS*/", json.dumps(icons())),
        ("/*PICTURES*/", assets),
        ("/*JS*/", js),
    ):
        assert page.count(mark) == 1, mark
        page = page.replace(mark, value)
    OUT.write_text(page, encoding="utf-8")
    print(f"{OUT.name}: {OUT.stat().st_size / 1e6:.1f} MB")


if __name__ == "__main__":
    main()

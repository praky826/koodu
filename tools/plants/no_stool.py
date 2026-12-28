"""Takes the wooden stool out from under the pothos and spider plants, in the pictures already
made (`grow.py` no longer builds it). Every picture was taken with one camera, so the outline
of the bowl is the same in all of them: below it only leaves are kept.

    uv run python tools/plants/no_stool.py      once, then `finish.py` for bounds.json
"""

from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter

PLANTS = Path(__file__).resolve().parents[2] / "web" / "public" / "plants"
SIZE = (720, 900)
# The left half of the bowl's lower outline, from the rim to the middle of its foot.
BOWL = [(231, 549), (237, 563), (237, 580), (241, 600), (250, 620), (266, 634), (281, 647),
        (304, 659), (330, 667), (360, 670)]  # fmt: skip


def bowl():
    """White where the bowl and all above it are."""
    edge = [(0, 0), (720, 0), (720, 549), *[(720 - x, y) for x, y in BOWL]]
    edge += [*BOWL[::-1][1:], (0, 549)]
    big = Image.new("L", (SIZE[0] * 4, SIZE[1] * 4), 0)
    ImageDraw.Draw(big).polygon([(x * 4, y * 4) for x, y in edge], fill=255)
    return big.resize(SIZE, Image.LANCZOS)


def green(picture):
    """White on leaves: more green than red, which the wood never is."""
    r, g, b, a = picture.split()
    leaf = ImageChops.subtract(g, r, offset=0).point(lambda v: 255 if v > 6 else 0)
    return ImageChops.multiply(leaf.filter(ImageFilter.MaxFilter(3)), a)


def cut(file, keep):
    picture = Image.open(file).convert("RGBA")
    mask = keep if picture.size == SIZE else keep.resize(picture.size, Image.LANCZOS)
    picture.putalpha(ImageChops.multiply(picture.getchannel("A"), mask))
    picture.save(file, "WEBP", quality=82, method=4)


def main():
    pot = bowl()
    for name in ("pothos", "spider"):
        home = PLANTS / name
        for file in sorted(home.rglob("*.webp")):
            shot = file.relative_to(home)
            if shot.parts[0] in ("plant", "mini"):
                continue
            small = home / "mini" / shot
            if shot.parts[0] == "pot":
                cut(file, pot)
                continue
            leaves = home / "plant" / shot
            if leaves.exists():
                over = Image.open(leaves).getchannel("A")
            else:
                over = green(Image.open(file).convert("RGBA"))
            keep = ImageChops.lighter(pot, over)
            cut(file, keep)
            if small.exists():
                cut(small, keep)
        # Small pictures with no large one of the same name.
        for small in sorted((home / "mini").rglob("*.webp")):
            if not (home / small.relative_to(home / "mini")).exists():
                large = Image.open(small).convert("RGBA").resize(SIZE, Image.LANCZOS)
                cut(small, ImageChops.lighter(pot, green(large)))


if __name__ == "__main__":
    main()

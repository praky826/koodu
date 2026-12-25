"""Draw the app icons (a tulsi sprig in a pot). Run: uv run python tools/icons.py"""

from pathlib import Path

from PIL import Image, ImageDraw

GREEN, PAPER, TERRACOTTA, LEAF = "#1F4D36", "#FAF6F0", "#A84A2A", "#8DBB5C"
OUT = Path(__file__).resolve().parents[1] / "web" / "public" / "icons"


def draw(size: int, scale: float) -> Image.Image:
    big = 1024
    image = Image.new("RGB", (big, big), GREEN)
    d = ImageDraw.Draw(image)

    def p(x, y):
        return (512 + (x - 512) * scale, 512 + (y - 512) * scale)

    d.line([p(512, 620), p(512, 260)], fill=PAPER, width=int(30 * scale))
    for cx, cy, w, h in [
        (400, 500, 210, 100),
        (624, 440, 210, 100),
        (420, 350, 170, 90),
        (604, 300, 170, 90),
        (512, 230, 100, 170),
    ]:
        d.ellipse([p(cx - w / 2, cy - h / 2), p(cx + w / 2, cy + h / 2)], fill=LEAF)
    d.polygon([p(312, 620), p(712, 620), p(650, 850), p(374, 850)], fill=TERRACOTTA)
    d.rounded_rectangle([p(290, 590), p(734, 660)], radius=20 * scale, fill=TERRACOTTA)
    return image.resize((size, size), Image.LANCZOS)


if __name__ == "__main__":
    OUT.mkdir(parents=True, exist_ok=True)
    draw(192, 1.0).save(OUT / "icon-192.png")
    draw(512, 1.0).save(OUT / "icon-512.png")
    draw(512, 0.75).save(OUT / "maskable-512.png")

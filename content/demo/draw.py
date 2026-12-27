"""Draws the sample pictures of the demo sandbox. They are illustrations made of shapes,
never photos, so no real person is in them.

    uv run python content/demo/draw.py
"""

import math
from pathlib import Path

from PIL import Image, ImageDraw

SIZE = 960
BIG = SIZE * 2  # drawn twice as large, then shrunk, for smooth edges
HERE = Path(__file__).parent


class Canvas:
    def __init__(self, sky: str, ground: str | None = None, horizon: int = 660):
        self.image = Image.new("RGB", (BIG, BIG), sky)
        self.d = ImageDraw.Draw(self.image)
        if ground:
            self.box(0, horizon, 960, 960, ground)

    def _p(self, *values):
        return [v * 2 for v in values]

    def box(self, x0, y0, x1, y1, fill, r=0):
        self.d.rounded_rectangle(self._p(x0, y0, x1, y1), radius=r * 2, fill=fill)

    def oval(self, x, y, rx, ry, fill):
        self.d.ellipse(self._p(x - rx, y - ry, x + rx, y + ry), fill=fill)

    def arc(self, x, y, rx, ry, start, end, fill, width):
        self.d.arc(self._p(x - rx, y - ry, x + rx, y + ry), start, end, fill=fill, width=width * 2)

    def poly(self, points, fill):
        self.d.polygon([(x * 2, y * 2) for x, y in points], fill=fill)

    def line(self, points, fill, width):
        xy = [(x * 2, y * 2) for x, y in points]
        self.d.line(xy, fill=fill, width=width * 2, joint="curve")
        for x, y in (points[0], points[-1]):
            self.oval(x, y, width / 2, width / 2, fill)

    def save(self, name: str):
        self.image.resize((SIZE, SIZE), Image.LANCZOS).save(
            HERE / f"{name}.webp", "WEBP", quality=80, method=6
        )


def petals(c, x, y, n, length, width, fill, turn=0):
    for i in range(n):
        a = math.radians(turn + i * 360 / n)
        side = a + math.pi / 2
        mid = (x + math.cos(a) * length * 0.6, y + math.sin(a) * length * 0.6)
        tip = (x + math.cos(a) * length, y + math.sin(a) * length)
        c.poly(
            [
                (x, y),
                (mid[0] + math.cos(side) * width, mid[1] + math.sin(side) * width),
                tip,
                (mid[0] - math.cos(side) * width, mid[1] - math.sin(side) * width),
            ],
            fill,
        )
        c.oval(
            tip[0] - math.cos(a) * width * 0.6,
            tip[1] - math.sin(a) * width * 0.6,
            width * 0.6,
            width * 0.6,
            fill,
        )


def steam(c, x, y, colour="#ffffff"):
    for dx in (-90, 0, 90):
        points = [(x + dx + 26 * math.sin(t / 18), y - t) for t in range(0, 170, 6)]
        c.line(points, colour, 14)


def chai():
    c = Canvas("#f6d9a8", "#8a5a3b", 640)
    c.oval(480, 760, 300, 70, "#e9e2d6")
    c.arc(690, 560, 90, 90, -80, 100, "#c65d3b", 36)
    c.poly([(270, 440), (690, 440), (630, 750), (330, 750)], "#c65d3b")
    c.oval(480, 750, 150, 30, "#c65d3b")
    c.oval(480, 440, 210, 56, "#e98a63")
    c.oval(480, 446, 180, 40, "#b5773f")
    c.box(330, 560, 630, 590, "#fff0dc", 12)
    steam(c, 480, 370)
    c.oval(820, 770, 80, 80, "#d9a45b")
    for x, y in ((800, 750), (840, 770), (810, 800)):
        c.oval(x, y, 9, 9, "#a9743a")
    c.save("chai")


def dosa():
    c = Canvas("#2f5d50")
    c.oval(480, 500, 420, 400, "#d7dcd8")
    c.oval(480, 500, 380, 360, "#eef0ec")
    c.oval(450, 540, 300, 230, "#d99a3d")
    c.oval(440, 525, 260, 195, "#eab357")
    for x, y, r in ((340, 470, 30), (500, 600, 40), (560, 470, 22), (380, 600, 24), (470, 440, 18)):
        c.oval(x, y, r, r * 0.8, "#c9822c")
    for x, y, inside in ((700, 300, "#7fae54"), (770, 470, "#d0552f")):
        c.oval(x, y, 100, 90, "#b9bfbb")
        c.oval(x, y, 80, 70, inside)
    c.oval(690, 285, 14, 8, "#3d6b32")
    c.oval(725, 315, 14, 8, "#3d6b32")
    steam(c, 380, 300)
    c.save("dosa")


def walk():
    c = Canvas("#bfe3ea", "#8fbf63")
    c.oval(790, 160, 80, 80, "#ffd45c")
    c.poly([(380, 960), (460, 660), (520, 660), (760, 960)], "#e3c79a")
    c.box(235, 380, 295, 740, "#7a5236", 20)
    c.line([(265, 520), (350, 430)], "#7a5236", 26)
    for x, y, r, fill in (
        (180, 330, 150, "#3f7a3f"),
        (340, 300, 160, "#4c8a45"),
        (260, 200, 150, "#67a24d"),
    ):
        c.oval(x, y, r, r * 0.9, fill)
    for x, y in ((180, 260), (300, 180), (390, 320), (230, 380)):
        c.oval(x, y, 14, 14, "#f2c14e")
    for x, y in ((600, 720), (850, 800), (120, 850)):
        petals(c, x, y, 5, 40, 16, "#f4f0ff")
        c.oval(x, y, 11, 11, "#f2b134")
    c.save("walk")


def sunset():
    c = Canvas("#f7a35c")
    c.box(0, 0, 960, 220, "#8a5d8f")
    c.box(0, 200, 960, 400, "#d9717a")
    c.oval(480, 600, 190, 190, "#ffd86b")
    c.poly(
        [(0, 650), (230, 520), (460, 700), (720, 540), (960, 660), (960, 960), (0, 960)], "#4a2c4f"
    )
    c.box(0, 760, 960, 960, "#2e1c33")
    for x in (80, 280, 640, 820):
        c.box(x, 690, x + 110, 800, "#2e1c33")
        c.box(x + 40, 720, x + 66, 746, "#ffd86b")
    for x, y in ((250, 250), (330, 300), (700, 210)):
        c.arc(x, y, 30, 18, 190, 340, "#2e1c33", 7)
        c.arc(x + 56, y, 30, 18, 200, 350, "#2e1c33", 7)
    c.box(0, 0, 60, 960, "#6b4a35")
    c.box(900, 0, 960, 960, "#6b4a35")
    c.box(0, 880, 960, 960, "#8a6247")
    c.save("sunset")


def hibiscus():
    c = Canvas("#dceccf")
    c.line([(480, 960), (500, 640), (480, 470)], "#3f7a3f", 30)
    for x, y, turn in ((330, 760, 200), (660, 690, -20)):
        petals(c, x, y, 1, 170, 70, "#4c8a45", turn)
    petals(c, 480, 430, 5, 310, 150, "#c8324a", -90)
    petals(c, 480, 430, 5, 220, 90, "#e14b62", -90)
    c.oval(480, 430, 70, 70, "#7c1830")
    c.line([(480, 430), (600, 270), (650, 210)], "#f2b134", 20)
    for x, y in ((650, 210), (622, 196), (668, 236), (600, 240)):
        c.oval(x, y, 18, 18, "#ffd45c")
    c.save("hibiscus")


def puppy():
    c = Canvas("#cfe3ad", "#b98d63", 700)
    brown, dark, pale = "#c98d52", "#7a4a2b", "#f4dfc0"
    c.oval(480, 720, 210, 170, brown)
    c.oval(480, 760, 110, 120, pale)
    for x in (370, 590):
        c.oval(x, 860, 70, 40, pale)
    c.oval(300, 370, 90, 170, dark)
    c.oval(660, 370, 90, 170, dark)
    c.oval(480, 410, 220, 200, brown)
    c.oval(480, 500, 125, 95, pale)
    for x in (400, 560):
        c.oval(x, 370, 30, 36, "#2a1a12")
        c.oval(x + 9, 358, 9, 11, "#ffffff")
    c.oval(480, 460, 44, 32, "#2a1a12")
    c.arc(452, 505, 30, 26, 0, 160, "#2a1a12", 8)
    c.arc(508, 505, 30, 26, 20, 180, "#2a1a12", 8)
    c.oval(480, 560, 32, 38, "#e77c85")
    c.box(330, 590, 630, 626, "#a84a2a", 18)
    c.oval(480, 640, 28, 28, "#ffd45c")
    c.save("puppy")


def code():
    c = Canvas("#3b4a6b", "#8a6247", 720)
    c.box(170, 170, 790, 640, "#22252e", 30)
    c.box(200, 200, 760, 610, "#101420", 12)
    colours = ["#8fd18a", "#f2b134", "#7fc4f0", "#e77c85", "#c7a7ee"]
    for i in range(11):
        x = 230 + (i % 3) * 36
        y = 232 + i * 33
        c.box(x, y, x + 90 + (i * 67) % 200, y + 16, colours[i % 5], 8)
        if i % 2:
            start = x + 110 + (i * 67) % 200
            c.box(start, y, start + 80, y + 16, colours[(i + 2) % 5], 8)
    c.poly([(110, 730), (850, 730), (790, 640), (170, 640)], "#b9bec8")
    c.box(110, 725, 850, 755, "#8d94a3", 14)
    c.box(420, 660, 540, 700, "#9aa1af", 8)
    c.oval(880, 840, 60, 24, "#e9e2d6")
    c.box(830, 750, 930, 840, "#d9724b", 16)
    c.save("code")


def run():
    c = Canvas("#ffdfb0", "#c9603c", 620)
    c.oval(170, 190, 90, 90, "#ffb347")
    for y in (700, 810, 920):
        c.line([(0, y), (960, y - 40)], "#f4e6d6", 12)
    for dx, dy, upper in ((0, 0, "#1f4d36"), (240, 150, "#2d6a4c")):
        c.poly(
            [
                (180 + dx, 520 + dy),
                (300 + dx, 470 + dy),
                (380 + dx, 560 + dy),
                (600 + dx, 600 + dy),
                (620 + dx, 660 + dy),
                (180 + dx, 660 + dy),
            ],
            upper,
        )
        c.box(170 + dx, 645 + dy, 630 + dx, 690 + dy, "#f7f3ec", 22)
        for i in range(3):
            c.line(
                [(330 + dx + i * 50, 540 + dy + i * 16), (300 + dx + i * 50, 585 + dy + i * 14)],
                "#f7f3ec",
                12,
            )
    c.save("run")


def maggi():
    c = Canvas("#1d2340")
    c.oval(760, 170, 90, 90, "#f4efd8")
    c.oval(800, 140, 80, 80, "#1d2340")
    for x, y in ((120, 120), (300, 200), (520, 90), (880, 360), (90, 380)):
        c.oval(x, y, 7, 7, "#f4efd8")
    c.box(0, 740, 960, 960, "#5a3a2a")
    c.poly([(180, 520), (780, 520), (690, 780), (270, 780)], "#d0552f")
    c.oval(480, 780, 210, 40, "#d0552f")
    c.oval(480, 520, 300, 90, "#f08a5d")
    c.oval(480, 524, 268, 70, "#f2c14e")
    for i in range(12):
        x = 260 + i * 36
        c.arc(x + 20, 520 + (i % 3) * 14, 52, 30, 180, 380, "#ffe08a", 11)
    for x, y in ((370, 505), (470, 545), (590, 500), (520, 480)):
        c.oval(x, y, 16, 12, "#4c8a45")
    c.line([(600, 500), (880, 250)], "#d7dcd8", 26)
    steam(c, 440, 420, "#cfd3e6")
    c.save("maggi")


def books():
    c = Canvas("#e8dcf0", "#8a6247", 720)
    for x0, y0, x1, fill in (
        (190, 620, 760, "#1f4d36"),
        (240, 530, 800, "#a84a2a"),
        (180, 450, 700, "#3b6ea5"),
        (260, 370, 730, "#f2b134"),
    ):
        c.box(x0, y0, x1, y0 + 90, fill, 14)
        c.box(x0 + 40, y0 + 14, x1, y0 + 74, "#fbf6ea", 6)
        for y in (y0 + 32, y0 + 52):
            c.line([(x0 + 70, y), (x1 - 30, y)], "#d8cfc0", 5)
    c.line([(830, 700), (830, 250), (700, 180)], "#2a211c", 22)
    c.poly([(640, 130), (760, 150), (720, 280), (590, 240)], "#a84a2a")
    c.oval(830, 705, 80, 22, "#2a211c")
    c.oval(330, 320, 70, 56, "#ffffff")
    c.box(260, 320, 400, 372, "#ffffff", 10)
    c.save("books")


def paper():
    c = Canvas("#f3c9a4", "#a36f4c", 560)
    c.poly([(130, 300), (480, 370), (480, 820), (130, 740)], "#f7f3ec")
    c.poly([(480, 370), (830, 300), (830, 740), (480, 820)], "#ebe4d6")
    for left, right, tilt in ((170, 440, 1), (520, 790, -1)):
        for i in range(9):
            y = 400 + i * 40 + (0 if tilt > 0 else 55)
            c.line([(left, y), (right, y + tilt * 52)], "#9a9088", 9)
    c.box(560, 450, 750, 560, "#7fae54", 8)
    c.oval(800, 180, 85, 40, "#e9e2d6")
    c.box(725, 180, 875, 260, "#f7f3ec", 24)
    c.oval(800, 180, 60, 24, "#b5773f")
    c.arc(880, 215, 34, 34, -90, 90, "#f7f3ec", 16)
    c.save("paper")


def song():
    c = Canvas("#5b2a55", "#3a1a37", 760)
    for x, y, r in ((200, 250, 210), (760, 300, 230)):
        c.oval(x, y, r, r, "#6f3568")
    c.line([(480, 620), (480, 880)], "#d7dcd8", 36)
    c.oval(480, 885, 150, 30, "#d7dcd8")
    c.arc(480, 500, 190, 190, 0, 180, "#d7dcd8", 30)
    c.box(350, 160, 610, 600, "#b9bec8", 130)
    for y in range(230, 560, 55):
        c.line([(375, y), (585, y)], "#6c7282", 10)
    c.line([(480, 175), (480, 585)], "#6c7282", 10)
    for x, y, fill in ((170, 420, "#f2b134"), (770, 520, "#7fc4f0"), (800, 180, "#e77c85")):
        c.oval(x, y, 42, 32, fill)
        c.line([(x + 38, y), (x + 38, y - 130), (x + 92, y - 96)], fill, 14)
    c.save("song")


def rangoli():
    c = Canvas("#8c3b2a")
    for r, fill in ((440, "#a84a2a"), (410, "#8c3b2a")):
        c.oval(480, 480, r, r, fill)
    petals(c, 480, 480, 12, 380, 80, "#f2b134")
    petals(c, 480, 480, 12, 300, 62, "#f7f3ec", 15)
    petals(c, 480, 480, 8, 230, 70, "#e14b62")
    petals(c, 480, 480, 8, 150, 48, "#4c8a45", 22)
    c.oval(480, 480, 66, 66, "#ffd45c")
    c.oval(480, 480, 30, 30, "#7c1830")
    for i in range(24):
        a = math.radians(i * 15)
        c.oval(480 + 425 * math.cos(a), 480 + 425 * math.sin(a), 13, 13, "#fff0dc")
    c.save("rangoli")


def scooter():
    c = Canvas("#c9dbe4", "#6d6a70", 640)
    for x, w, h, fill in (
        (0, 190, 420, "#9aa8b8"),
        (210, 150, 300, "#b6a99a"),
        (700, 260, 460, "#8fa3a0"),
    ):
        c.box(x, 640 - h, x + w, 640, fill)
        for wx in range(x + 24, x + w - 40, 56):
            for wy in range(670 - h, 600, 72):
                c.box(wx, wy, wx + 30, wy + 40, "#f4efd8", 4)
    for x in (260, 700):
        c.oval(x, 760, 105, 105, "#2a211c")
        c.oval(x, 760, 45, 45, "#d7dcd8")
    c.poly(
        [
            (190, 700),
            (260, 560),
            (500, 560),
            (540, 700),
            (650, 700),
            (640, 520),
            (700, 500),
            (770, 700),
            (700, 740),
            (260, 740),
        ],
        "#1f8a80",
    )
    c.box(250, 525, 490, 575, "#2a211c", 24)
    c.line([(690, 520), (650, 390), (590, 375)], "#2a211c", 22)
    c.oval(668, 410, 34, 34, "#ffd45c")
    for y in (840, 900):
        for x in range(30, 960, 190):
            c.box(x, y, x + 100, y + 14, "#f4efd8", 6)
    c.save("scooter")


if __name__ == "__main__":
    for draw in (
        chai,
        dosa,
        walk,
        sunset,
        hibiscus,
        puppy,
        code,
        run,
        maggi,
        books,
        paper,
        song,
        rangoli,
        scooter,
    ):
        draw()

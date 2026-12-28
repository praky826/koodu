"""Grows Koodu's six plants as 3D shapes. `render.py` photographs them.

Every plant is one continuous growth, `g` from 0 (seed) to 1 (flourishing): each leaf, vine and
flower has a moment at which it is born and then opens, so a later picture always contains the
earlier plant. `sig` (0 to 1) is the signature milestone: flower spikes, longer vines, plantlets,
leaves rising in prayer, new leaf clusters, big flowers. `wind` is the phase of a breeze.
"""

import functools
import math
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter, ImageOps

UP = np.array([0.0, 0.0, 1.0])


def rgb(value: str) -> np.ndarray:
    s = np.array([int(value[i : i + 2], 16) / 255 for i in (1, 3, 5)])
    return np.where(s <= 0.04045, s / 12.92, ((s + 0.055) / 1.055) ** 2.4)


def mix(a, b, k):
    k = np.clip(np.asarray(k, float), 0, 1)[..., None]
    return np.asarray(a) * (1 - k) + np.asarray(b) * k


DRY = rgb("#a07a45")
CRISP = rgb("#7a5230")
# How each plant shows a long quiet: which part of its leaves take part (share), whether the
# outer and lower ones go first (outer), how far the brown comes in from the edge or the tip,
# how much a leaf curls up, narrows and hangs, and the colour it passes through.
THIRST = {
    "tulsi": dict(
        share=0.60, outer=0.60, edge=1.0, tip=0.3, curl=1.1, narrow=0.35, hang=0.55, pale="#a9a04a"
    ),
    "pothos": dict(
        share=0.42, outer=0.35, edge=0.5, tip=0.5, curl=1.3, narrow=0.40, hang=0.35, pale="#d0b64a"
    ),
    "spider": dict(
        share=0.95, outer=0.15, edge=0.0, tip=1.6, curl=0.2, narrow=0.10, hang=0.18, pale="#c9bf7a"
    ),
    "prayer": dict(
        share=0.50, outer=0.45, edge=0.9, tip=0.5, curl=1.7, narrow=0.45, hang=0.30, pale="#a8a262"
    ),
    "peperomia": dict(
        share=0.40, outer=0.75, edge=0.3, tip=0.2, curl=-0.5, narrow=0.18, hang=0.75, pale="#cdb94e"
    ),
    "hibiscus": dict(
        share=0.45, outer=0.60, edge=0.8, tip=0.5, curl=1.0, narrow=0.35, hang=0.60, pale="#c2a743"
    ),
}


def ease(x):
    x = min(1.0, max(0.0, x))
    return x * x * (3 - 2 * x)


def unit(v):
    v = np.asarray(v, float)
    return v / (np.linalg.norm(v) + 1e-9)


def polar(a, up=0.0):
    return unit([math.cos(a), math.sin(a), up])


class Mesh:
    """Collects quads with a colour at each point, one mesh for each material."""

    def __init__(self):
        self.v, self.f, self.c, self.n = [], [], [], 0

    def grid(self, points, colours, close=False):
        nu, nv = points.shape[:2]
        i = np.arange(nu * nv).reshape(nu, nv) + self.n
        if close:
            i = np.concatenate([i, i[:, :1]], axis=1)
        self.f.append(np.stack([i[:-1, :-1], i[1:, :-1], i[1:, 1:], i[:-1, 1:]], -1).reshape(-1, 4))
        self.v.append(points.reshape(-1, 3))
        self.c.append(
            np.broadcast_to(colours, (nu, nv, np.shape(colours)[-1])).reshape(nu * nv, -1)
        )
        self.n += nu * nv


class Plant:
    def __init__(self, seed, g, sig, wind, breeze=1.0, dry=0.0, kind="tulsi"):
        self.dry, self.thirst = dry, THIRST[kind]
        self.seed, self.rng = seed, np.random.default_rng(seed)
        self.g, self.sig, self.phase, self.breeze = g, sig, wind, breeze
        self.parts = {k: Mesh() for k in ("leaf", "gloss", "stem", "petal", "pot", "soil", "wood")}

    # --- movement
    def blow(self, p, loose=1.0):
        """Where a breeze carries a point: more the higher and the looser it is."""
        if self.phase is None:
            return np.asarray(p, float)
        p = np.asarray(p, float)
        reach = 0.030 * self.breeze * loose * np.clip(abs(p[..., 2] - SOIL) + 0.15, 0, 2) ** 1.3
        s = np.sin(self.phase + 1.7 * p[..., 0] + 1.1 * p[..., 1])
        out = p.copy()
        out[..., 0] += reach * s
        out[..., 2] += 0.25 * reach * np.sin(self.phase * 1.0 + 2.3 * p[..., 0])
        return out

    def seeded(self):
        """What is there so far (pot, soil and seedling) keeps its size in `rise`."""
        self.fixed = {k: len(part.v) for k, part in self.parts.items()}

    def rise(self, young):
        """A young plant is smaller all over, `young` of its full size, not only less full."""
        size = young + (1 - young) * self.g
        middle = np.array([0.0, 0.0, SOIL])
        for k in ("leaf", "gloss", "stem", "petal"):
            v = self.parts[k].v
            for i in range(self.fixed[k], len(v)):
                v[i] = middle + (v[i] - middle) * size

    def born(self, at, takes=0.18):
        return ease((self.g - at) / takes)

    def withered(self, at, part):
        """How dry the leaf at `at` is, 0 to 1. The same leaves every time, more of them the
        longer it is quiet, and never all: the plant always lives."""
        if not self.dry:
            return 0.0
        x, y, z = (float(q) for q in at)
        luck = math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453 % 1
        if part == "petal":
            return min(1.0, self.dry)
        out = 0.7 * min(1.0, math.hypot(x, y) / 0.55) + 0.3 * min(1.0, max(0.0, (1.9 - z) / 1.0))
        w = self.thirst["outer"]
        rank = (1 - w) * luck + w * (1 - out) * 1.25
        much = ease((self.dry * self.thirst["share"] - rank) / 0.16 + 0.25 * self.dry)
        return min(1.0, much * (0.35 + 0.65 * self.dry))

    def dried(self, colour, much, part, luck):
        """The leaf's own colouring, with age laid over it."""
        t, fade = self.thirst, min(1.0, self.dry)

        def aged(U, V):
            c = np.broadcast_to(colour(U, V), (*U.shape, 3))
            if part == "petal":  # a bloom fades and browns from its edge
                c = mix(c, rgb("#a8646a"), np.full(U.shape, 0.75 * fade))
                return mix(
                    c, CRISP, 0.8 * fade * np.clip((U - 0.75) * 4 + 0.2 * np.sin(V * 9), 0, 1)
                )
            grey = c.mean(-1, keepdims=True) * np.array([1.15, 1.05, 0.55])
            c = mix(c, grey, np.full(U.shape, 0.38 * fade))  # the whole plant is a little duller
            c = mix(c, rgb(t["pale"]) * 0.8, np.full(U.shape, 0.75 * much))
            wander = 0.08 * np.sin(U * 17 + luck * 9) + 0.06 * np.sin(V * 11 + luck * 5)
            rim = np.clip((np.abs(V) + wander - (1.15 - 0.75 * much * t["edge"])) * 5, 0, 1)
            tip = np.clip((U + 0.4 * wander - (1.06 - 0.30 * much * t["tip"])) * 9, 0, 1)
            brown = np.maximum(rim * (t["edge"] > 0), tip) * min(1, 1.6 * much)
            return mix(c, mix(DRY, CRISP, np.full(U.shape, luck)), brown)

        return aged

    # --- shapes
    def tube(self, points, r0, r1, colour, tip=None, part="stem", sides=8):
        p = np.asarray(points, float)
        if len(p) < 2:
            return
        t = np.gradient(p, axis=0)
        t /= np.linalg.norm(t, axis=1, keepdims=True) + 1e-9
        side = np.cross(t, [0.31, 0.17, 0.93])
        side /= np.linalg.norm(side, axis=1, keepdims=True) + 1e-9
        other = np.cross(t, side)
        k = np.linspace(0, 1, len(p))
        r = (r0 + (r1 - r0) * k)[:, None, None]
        a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
        ring = side[:, None] * np.cos(a)[None, :, None] + other[:, None] * np.sin(a)[None, :, None]
        shades = mix(colour, colour if tip is None else tip, k)[:, None]
        self.parts[part].grid(
            p[:, None] + ring * r, np.broadcast_to(shades, (len(p), sides, 3)), close=True
        )

    def blob(self, at, r, colour, part="petal", stretch=(1, 1, 1)):
        u = np.linspace(0.02, math.pi - 0.02, 7)[:, None]
        a = np.linspace(0, 2 * math.pi, 9, endpoint=False)[None]
        ball = np.stack(
            [np.sin(u) * np.cos(a), np.sin(u) * np.sin(a), np.cos(u) * np.ones_like(a)], -1
        )
        self.parts[part].grid(np.asarray(at) + ball * r * np.array(stretch), colour, close=True)

    def leaf(
        self,
        at,
        along,
        up,
        length,
        width,
        shape,
        colour,
        bend=0.6,
        fold=0.25,
        lobe=0.0,
        ripple=0.0,
        waves=4,
        veins=0.0,
        vein_n=7,
        part="leaf",
        nu=18,
        nv=13,
        roll=0.0,
        twist=0.0,
    ):
        """A blade growing from `at` in the direction `along`, its upper face towards `up`."""
        if length < 0.004:
            return
        if self.dry:
            much, t = self.withered(at, part), self.thirst
            luck = abs(math.sin(float(at[0]) * 91.7 + float(at[1]) * 47.3))
            colour = self.dried(colour, much, part, luck)
            if part == "petal":
                old = min(1.0, self.dry)
                bend, width = bend + 0.7 * old, width * (1 - 0.30 * old)
                along = unit(np.asarray(along) - UP * 0.35 * old)
            else:
                fold += t["curl"] * much
                width *= 1 - t["narrow"] * much
                bend += 0.7 * abs(t["curl"]) * much
                along = unit(unit(along) - UP * (t["hang"] * much + 0.10 * self.dry))
                twist += (luck - 0.5) * 1.1 * much * min(1, abs(t["curl"]))
        u = np.linspace(0, 1, nu)
        v = np.linspace(-1, 1, nv)
        U, V = np.meshgrid(u, v, indexing="ij")
        angle = -bend * u**1.3
        step = 1 / (nu - 1)
        x = np.concatenate([[0], np.cumsum(np.cos(angle[:-1]) * step)])
        z = np.concatenate([[0], np.cumsum(np.sin(angle[:-1]) * step)])
        w = shape(u)[:, None]
        half = V * w * width / length / 2
        X = x[:, None] - lobe * np.abs(V) ** 1.7 * (1 - u[:, None]) ** 2.2
        Y = half.copy()
        Z = z[:, None] + fold * np.abs(half)
        if roll:  # a new leaf is still a tube
            turn = roll * V * 2.6
            r = w * width / length / 2 / (2.6 * roll + 1e-6)
            Y, Z = r * np.sin(turn), z[:, None] + r * (1 - np.cos(turn))
        if ripple:
            Z = Z + ripple * np.abs(V) ** 2 * w * np.sin(2 * math.pi * waves * U + 1.3 * V)
        if veins:
            Z = Z + veins * w * np.cos(2 * math.pi * vein_n * (U - 0.32 * np.abs(V)))
            Z = Z - veins * 2.2 * w * np.exp(-((V / 0.09) ** 2))
        a = unit(along)
        n = np.asarray(up, float)
        n = unit(n - a * np.dot(n, a))
        s = np.cross(n, a)
        if twist:
            n, s = (
                n * math.cos(twist) + s * math.sin(twist),
                s * math.cos(twist) - n * math.sin(twist),
            )
        points = np.asarray(at) + length * (X[..., None] * a + Y[..., None] * s + Z[..., None] * n)
        self.parts[part].grid(points, colour(U, V))

    def turned(self, profile, colour, part="pot", sides=128, centre=(0, 0), step=0.012):
        """A pot: a profile of (radius, height) turned on a wheel."""
        p = np.asarray(profile, float)
        dense = [p[0]]
        for a, b in zip(p[:-1], p[1:], strict=False):
            n = max(2, int(np.linalg.norm(b - a) / step))
            dense += [a + (b - a) * k / n for k in range(1, n + 1)]
        p = np.array(dense)
        a = np.linspace(0, 2 * math.pi, sides, endpoint=False)
        points = np.stack(
            [
                centre[0] + p[:, :1] * np.cos(a),
                centre[1] + p[:, :1] * np.sin(a),
                np.repeat(p[:, 1:], sides, axis=1),
            ],
            -1,
        )
        H, A = np.meshgrid(p[:, 1], a, indexing="ij")
        self.parts[part].grid(points, colour(H, A), close=True)


# --- outlines, along the leaf from stalk to tip ----------------------------------------


def ovate(u):
    return np.clip(np.sin(math.pi * np.clip(u, 0, 1) ** 0.72), 0, 1) ** 0.85 * (1 - 0.12 * u)


def round_leaf(u):
    return np.clip(np.sin(math.pi * np.clip(u, 0, 1) ** 1.12), 0, 1) ** 0.52


def oval(u):
    return np.clip(np.sin(math.pi * np.clip(u, 0, 1) ** 0.92), 0, 1) ** 0.6


def heart(u):
    return (
        np.clip(np.sin(math.pi * np.clip(0.16 + 0.84 * u, 0, 1) ** 0.70), 0, 1) ** 0.8
        * np.clip(u * 14, 0, 1) ** 0.5
    )


def strap(u):
    return np.clip(u * 9, 0.35, 1) ** 0.6 * (1 - u**2.6) ** 0.75


def petal(u):
    return np.clip(0.18 + 1.15 * np.sin(math.pi * np.clip(u, 0, 1) ** 1.35 * 0.93), 0, 1) ** 0.8


def saw(shape, teeth, depth):
    return lambda u: shape(u) * (1 + depth * (np.mod(u * teeth, 1) - 0.5))


# --- pots -------------------------------------------------------------------------------

SOIL = 0.86  # every plant starts at this height, so the pictures line up


def soil(plant, r, z=SOIL):
    rng = np.random.default_rng(5)
    rr = np.linspace(0.001, r, 26)
    a = np.linspace(0, 2 * math.pi, 90, endpoint=False)
    R, A = np.meshgrid(rr, a, indexing="ij")
    bumps = rng.normal(0, 0.010, R.shape) + 0.035 * (1 - (R / r) ** 2)
    points = np.stack([R * np.cos(A), R * np.sin(A), z + bumps], -1)
    colour = mix(rgb("#2a1a12"), rgb("#5a3b28"), rng.random(R.shape) ** 2)
    plant.parts["soil"].grid(points, colour, close=True)
    for _ in range(70):
        q, b = r * 0.93 * math.sqrt(rng.random()), rng.random() * 6.28
        plant.blob(
            [q * math.cos(b), q * math.sin(b), z + 0.03 * (1 - (q / r) ** 2) + 0.008],
            rng.uniform(0.007, 0.018),
            mix(rgb("#2b1b13"), rgb("#6d4a33"), rng.random()),
            "soil",
        )


LOGO = Path(__file__).with_name("logo.png")  # white where the logo is, from its animation
LOGO_HIGH, LOGO_MIDDLE = 0.47, 0.578
CLAY, BURNT = "#b4623c", "#7d3b22"
GLAZE, HONEY, IRON = "#fae6bf", "#d9a561", "#5f3a1e"
INK, DEEP = "#1f5a34", "#0c2a18"


def logo(H, A, radius, soft=0):
    """How much of the koodu logo there is at a height and an angle: it faces the camera."""
    with Image.open(LOGO) as image:
        image = ImageOps.expand(image.convert("L"), 40)
        ink = np.asarray(image.filter(ImageFilter.GaussianBlur(soft))) / 255.0
    high, wide = ink.shape
    size = LOGO_HIGH / (high - 80)
    x = (A - 1.5 * math.pi) * radius / size + wide / 2
    y = (LOGO_MIDDLE - H) / size + high / 2
    inside = (x > 0) & (x < wide - 1) & (y > 0) & (y < high - 1)
    x, y = np.clip(x, 0, wide - 1.001), np.clip(y, 0, high - 1.001)
    i, j = y.astype(int), x.astype(int)
    p, q = y - i, x - j
    top = ink[i, j] * (1 - q) + ink[i, j + 1] * q
    low = ink[i + 1, j] * (1 - q) + ink[i + 1, j + 1] * q
    return (top * (1 - p) + low * p) * inside


def clouds(H, A, high, wide, seed):
    """Soft patches from -1 to 1, about so high and so wide, that meet all the way round."""
    count = max(3, round(2 * math.pi * 0.42 / wide))
    spots = np.random.default_rng(seed).uniform(-1, 1, (int(2 / high) + 3, count))
    y, x = H / high, np.mod(A / (2 * math.pi), 1) * count
    i, j = y.astype(int), x.astype(int) % count
    p, q = y - i, x - np.floor(x)
    p, q = p * p * (3 - 2 * p), q * q * (3 - 2 * q)
    k = (j + 1) % count
    return (spots[i, j] * (1 - q) + spots[i, k] * q) * (1 - p) + (
        spots[i + 1, j] * (1 - q) + spots[i + 1, k] * q
    ) * p


def specks(H, A, count, small, large, seed):
    """Little round spots, as iron leaves in a glaze."""
    pick = np.random.default_rng(seed)
    out = np.zeros(H.shape)
    heights, angles = H[:, 0], A[0]
    for _ in range(count):
        r = small + (large - small) * pick.random() ** 4
        h, a = pick.uniform(0.25, 0.93), pick.uniform(0, 2 * math.pi)
        i = np.nonzero(np.abs(heights - h) < 2 * r)[0]
        j = np.nonzero(np.abs(angles - a) * 0.42 < 2 * r)[0]
        if len(i) and len(j):
            at = np.ix_(i, j)
            far = np.hypot(H[at] - h, (A[at] - a) * 0.42 * pick.uniform(0.8, 1.3)) / r
            out[at] = np.maximum(out[at], np.clip(1.5 - 1.5 * far, 0, 1) * pick.uniform(0.4, 1))
    return out


# The outline of the pot, (radius, height), from under its foot, up the belly and over the lip.
OUTLINE = (
    (0.001, 0.222), (0.270, 0.222), (0.292, 0.224), (0.301, 0.233), (0.303, 0.247),
    (0.303, 0.262), (0.314, 0.280), (0.340, 0.320), (0.372, 0.380), (0.400, 0.450),
    (0.420, 0.530), (0.430, 0.610), (0.431, 0.690), (0.424, 0.760), (0.414, 0.815),
    (0.410, 0.842), (0.416, 0.856), (0.434, 0.864), (0.448, 0.873), (0.453, 0.887),
    (0.451, 0.902), (0.443, 0.914), (0.430, 0.920), (0.416, 0.917), (0.406, 0.905),
    (0.400, 0.880), (0.394, 0.790),
)  # fmt: skip


def pot(plant):
    """The one pot all six plants stand in, as if thrown by hand: red clay, dipped in a cream
    glaze that stops short of the foot, with the koodu logo cut into it and filled with green."""
    plant.parts.update(shared_pot())


@functools.cache
def shared_pot():
    """It is always the same, so it is made once."""
    p = np.array(OUTLINE)
    ends = np.concatenate([2 * p[:1] - p[1:2], p, 2 * p[-1:] - p[-2:-1]])
    line = []
    for a, b, c, d in zip(ends[:-3], ends[1:-2], ends[2:-1], ends[3:], strict=True):
        n = max(2, int(np.linalg.norm(c - b) / 0.0019))
        k = np.linspace(0, 1, n, endpoint=False)[:, None]
        line.append(
            0.5 * (2 * b + (c - a) * k + (2 * a - 5 * b + 4 * c - d) * k**2
                   + (3 * b - a - 3 * c + d) * k**3)
        )  # fmt: skip
    line = np.concatenate(line)
    turn = np.linspace(0, 2 * math.pi, 1500, endpoint=False)
    H, A = np.meshgrid(line[:, 1], turn, indexing="ij")
    R = np.repeat(line[:, :1], len(turn), 1)
    outer = (np.arange(len(line)) < np.argmax(line[:, 1]))[:, None]
    wall = outer * np.clip((line[:, :1] - 0.27) / 0.02, 0, 1)  # the outside, that is seen

    # Where the glaze ends: not a straight line, and here and there it has run.
    ends_at = (
        0.302 + 0.010 * np.sin(A * 2 + 0.7) + 0.006 * np.sin(A * 5 + 2) + 0.003 * np.sin(A * 11)
    )
    pick = np.random.default_rng(21)
    for a in np.linspace(0, 2 * math.pi, 17, endpoint=False):
        a, w, far = a + pick.normal(0, 0.12), pick.uniform(0.05, 0.10), pick.uniform(0.0, 0.036)
        off = (np.mod(A - a + math.pi, 2 * math.pi) - math.pi) / w
        ends_at = ends_at - far * np.exp(-(off**4))
    dipped = np.clip((H - ends_at) / 0.004 + 0.5, 0, 1) * outer + (1 - outer) * (H > 0.895)

    ink, wide = logo(H, A, 0.43, 2) * wall, logo(H, A, 0.43, 11) * wall
    cut = np.clip((ink - 0.25) / 0.5, 0, 1)
    # Rings from the fingers of the potter, a little uneven, and a pot that is not quite round.
    lines = H + 0.006 * np.sin(A + 1) + 0.004 * clouds(H, A, 0.2, 0.5, 3)
    rings = clouds(lines, 0 * A, 0.021, 1, 3) + 0.45 * clouds(lines, 0 * A, 0.008, 1, 14)
    rings *= 1 + 0.7 * clouds(H, A, 0.10, 0.4, 4)
    body = np.clip((0.85 - H) / 0.03, 0, 1)
    R = (
        R
        + 0.0030 * np.cos(2 * A + 0.6)
        + wall * (0.0030 * rings * body * (1 - 0.7 * wide) + 0.0040 * clouds(H, A, 0.13, 0.22, 5))
        + wall * 0.0045 * np.clip((H - ends_at) / 0.012, 0, 1) ** 0.5
        - 0.0105 * cut
    )

    fine = np.random.default_rng(9).random(H.shape)
    patch = 0.6 * clouds(H, A, 0.10, 0.22, 6) + 0.4 * clouds(H, A, 0.03, 0.07, 7)
    clay = mix(rgb(CLAY), rgb(BURNT), 0.30 + 0.35 * patch + 0.25 * (fine - 0.5))
    clay = mix(clay, rgb("#d9a67c"), 0.35 * np.clip(clouds(H, A, 0.012, 0.16, 8), 0, 1))
    # The glaze is thin on every edge, and the clay shines through it there.
    lip = np.exp(-(((H - 0.914) / 0.010) ** 2)) * (0.75 + 0.35 * clouds(H, A, 0.1, 0.1, 10))
    under = np.exp(-(((H - 0.868) / 0.006) ** 2)) * outer * 0.45
    edge = np.exp(-(((H - ends_at) / 0.007) ** 2)) * 0.8
    thin = np.clip(lip + under + edge + 0.30 * np.clip(rings - 0.1, 0, 2) * body * wall, 0, 0.92)
    cream = mix(rgb(GLAZE), rgb(HONEY), 0.20 + 0.42 * patch + 0.10 * (fine - 0.5))
    cream = mix(cream, rgb("#a85f38"), thin)
    cream = mix(cream, rgb(IRON), 0.85 * specks(H, A, 2600, 0.0016, 0.0075, 12) * (1 - wide))
    # Round the cut the glaze has drawn back; in it the green lies deep.
    cream = mix(cream, rgb("#b98752"), 0.55 * np.clip(wide * 2.2, 0, 1) * (1 - cut) * (wide > 0.02))
    green = mix(rgb(INK), rgb(DEEP), np.clip((wide - 0.25) * 1.1 + 0.18 * patch, 0, 1))
    colour = mix(clay, cream, dipped)
    colour = mix(colour, green, cut)

    vessel = Plant(1, 0, 0, None)
    vessel.parts["pot"].grid(
        np.stack([R * np.cos(A), R * np.sin(A), H], -1),
        np.concatenate([colour, np.maximum(dipped, cut)[..., None]], -1),  # last: how glazed
        close=True,
    )
    soil(vessel, 0.402)
    return {part: vessel.parts[part] for part in ("pot", "soil")}


# --- the plants -------------------------------------------------------------------------


def seedling(plant, tint, spread=1.0, to=0.34):
    """The seed in its little hollow, then two first leaves. They give way to
    the real ones from `to` on, when those are taller, so that no day looks smaller."""
    g = plant.g
    if g < 0.10:
        seed = 1 - ease(g / 0.10)
        plant.blob(
            [0.02, -0.10, SOIL + 0.055],
            0.052 * (0.5 + 0.5 * seed),
            rgb("#8a6238"),
            "gloss",
            (1.3, 0.9, 0.8),
        )
        plant.tube(
            [[0.03, -0.10, SOIL + 0.06], [0.045, -0.105, SOIL + 0.115], [0.02, -0.11, SOIL + 0.15]],
            0.013,
            0.008,
            rgb("#d9e7b0"),
            rgb("#b8d67a"),
        )
    # Up out of the soil first, then taller and wider every day until the real leaves are there.
    size = 0.45 * ease(g / 0.10) + 0.95 * min(1, max(0, g - 0.05) / (to - 0.05))
    size *= 1 - ease((g - to) / 0.16)
    if size <= 0.02:
        return
    h = 0.18 * size
    foot = np.array([0.0, -0.02, SOIL + 0.02])
    top = plant.blow(foot + [0.012, 0, h])
    plant.tube([foot, (foot + top) / 2 + [0.012, 0, 0], top], 0.014, 0.011, rgb("#9dbb68"), tint)
    for a in (0.35, 0.35 + math.pi):
        plant.leaf(
            top,
            polar(a, 0.55),
            UP,
            0.15 * size * spread,
            0.10 * size * spread,
            round_leaf,
            lambda U, V: mix(tint, tint * 1.35, np.abs(V)),
            bend=0.5,
        )


def tulsi(plant):
    pot(plant)
    seedling(plant, rgb("#6fae4a"), to=0.42)
    plant.seeded()
    g = plant.g
    toothed = saw(ovate, 9, 0.16)

    def paint(age, tone):
        base = mix(rgb("#2c6b2f"), rgb("#7fbf4c"), age) * tone

        def colour(U, V):
            rib = np.exp(-((V / 0.07) ** 2)) * 0.5 + 0.22 * np.exp(
                -(((np.mod(U * 6 - 1.9 * np.abs(V), 1) - 0.5) / 0.12) ** 2)
            )
            return mix(np.broadcast_to(base, (*U.shape, 3)), rgb("#a9d47c"), rib)

        return colour

    def spike(at, along, size, k, rng):
        n = 13
        pts = [at + unit(along) * size * j / n + [0, 0, 0.04 * (j / n) ** 2] for j in range(n + 1)]
        plant.tube(pts, 0.008, 0.003, rgb("#7d5a78"), rgb("#9a6fa0"))
        for j in range(2, n + 1):
            r = 0.030 * (1 - 0.65 * j / n) * (0.6 + 0.4 * k)
            for m in range(6):
                a = m * math.pi / 3 + j * 0.5
                out = np.array([math.cos(a), math.sin(a), 0.15])
                plant.blob(
                    pts[j] + out * r,
                    r * 0.52,
                    mix(rgb("#6f4a78"), rgb("#8d6b4f"), rng.random() * 0.5),
                    stretch=(1, 1, 1.25),
                )
                if rng.random() < 0.75 * k:
                    plant.blob(
                        pts[j] + out * r * 1.7,
                        r * 0.40,
                        mix(rgb("#c79be0"), rgb("#f0dcff"), rng.random()),
                    )

    def shoot(root, heading, length, t0, t1, nodes, size, depth, key):
        """A stem that grows from t0 to t1, a pair of leaves at each node, each pair turned.
        `key` names the stem: its own dice, so that a new stem never moves an older one."""
        rng = np.random.default_rng((plant.seed, key))
        grown = ease((g - t0) / (t1 - t0))
        drift = rng.normal(0, 0.05, 3)
        turn = rng.random() * 3.14
        kids = [
            (rng.random(), rng.normal(0, 0.14), rng.random(2), rng.uniform(0.86, 1.1, 2))
            for _ in range(nodes)
        ]
        if grown <= 0.01:
            return
        ks = np.linspace(0, 1, 16)
        lean = unit(heading)
        path = np.array(
            [
                root
                + lean * length * grown * k
                + (drift + UP * 0.16 * (depth > 0)) * length * k * k * grown
                for k in ks
            ]
        )
        path = plant.blow(path)
        thick = {0: 0.030, 1: 0.017, 2: 0.010}[depth] * (0.45 + 0.55 * grown)
        plant.tube(
            path,
            thick,
            thick * 0.35,
            mix(rgb("#6b4a34"), rgb("#7a5a48"), 0.5) if depth == 0 and g > 0.5 else rgb("#6e6b3c"),
            rgb("#7f8f4a"),
        )
        for i, (_a, b, c, d) in enumerate(kids):
            k = (i + 1.0) / nodes
            open_ = ease((grown - k * 0.90) / 0.16)
            if open_ <= 0.02:
                continue
            here = int(min(1, k / grown) * 15)
            at = path[here]
            ahead = unit(path[min(15, here + 1)] - path[max(0, here - 1)])
            side = unit(np.cross(ahead, [0.3, 0.2, 0.9]))
            other = np.cross(ahead, side)
            for m in range(2):
                q = turn + i * math.pi / 2 + m * math.pi + b
                out = side * math.cos(q) + other * math.sin(q)
                L = size * (0.62 + 0.5 * (1 - k)) * d[m] * open_
                young = max(0.0, k / grown - 0.55) * 1.7
                plant.leaf(
                    at,
                    unit(out + ahead * 0.45 + UP * 0.1),
                    ahead * 0.6 + UP,
                    L,
                    L * 0.56,
                    toothed,
                    paint(young * c[m] + 0.12 * c[m], 0.82 + 0.4 * c[1 - m]),
                    bend=0.75,
                    fold=0.28,
                    veins=0.012,
                    vein_n=6,
                )
        if plant.sig > 0 and grown > 0.7 and (depth < 2 or turn > 1.7):
            k = ease(plant.sig * 1.35 - 0.35 * rng.random())
            if k > 0.05:
                spike(
                    path[-1],
                    path[-1] - path[-3] + UP * 0.03,
                    (0.27 if depth < 2 else 0.17) * k,
                    k,
                    rng,
                )
        return path, grown

    main = shoot(np.array([0, 0, SOIL]), [0.02, 0, 1], 1.16, 0.05, 0.86, 11, 0.27, 0, 0)
    if main is None:
        return
    path = main[0]
    for i in range(13):
        k = 0.10 + 0.056 * i
        a = i * 2.4 + 0.4
        root = path[min(15, int(k * 15))]
        length = 0.76 - 0.036 * i
        got = shoot(
            root,
            polar(a, 0.95 + 0.10 * i),
            length,
            0.22 + 0.034 * i,
            0.72 + 0.022 * i,
            7,
            0.235,
            1,
            10 + 10 * i,
        )
        if got is None:
            continue
        for j in range(2):
            shoot(
                got[0][5 + 5 * j],
                polar(a + (1.0 if j else -1.0), 1.1),
                length * 0.48,
                0.46 + 0.025 * i,
                0.90 + 0.007 * i,
                4,
                0.19,
                2,
                11 + 10 * i + j,
            )


def pothos(plant):
    pot(plant)
    seedling(plant, rgb("#86b84c"))
    plant.seeded()
    rng = plant.rng

    def paint(young, splash, seed):
        q = np.random.default_rng(seed)
        fx, fy, off = q.uniform(2, 4), q.uniform(5, 9), q.random(2) * 6
        base = mix(rgb("#1f6428"), rgb("#7db83c"), young)

        def colour(U, V):
            streak = np.sin(U * fx * 3 + off[0] + 2.2 * np.abs(V)) * np.sin(V * fy + off[1] + U * 4)
            fine = np.sin(V * 23 + U * 9 + off[0])
            k = np.clip((streak + 0.25 * fine - 1.15 + 1.1 * splash) * 2.4, 0, 0.88)
            out = mix(np.broadcast_to(base, (*U.shape, 3)), rgb("#d6d458"), k)
            return mix(out, rgb("#cfe29a"), 0.6 * np.exp(-((V / 0.045) ** 2)))

        return colour

    def blade(at, along, up, size, young, seed, bend=0.7):
        q = np.random.default_rng(seed)
        plant.leaf(
            at,
            along,
            up,
            size,
            size * 0.86,
            heart,
            paint(young, q.uniform(0.2, 0.75), seed),
            bend=bend * q.uniform(0.7, 1.2),
            fold=0.20,
            lobe=0.17,
            part="gloss",
            veins=0.004,
            vein_n=5,
            ripple=0.012,
            waves=2,
            nu=22,
            nv=17,
        )

    for i in range(26):  # the crown, on arching stalks
        a, tilt, size, seed = (
            i * 2.4 + rng.normal(0, 0.2),
            rng.uniform(0.35, 1.5),
            rng.uniform(0.23, 0.31),
            100 + i,
        )
        k = plant.born(0.12 + 0.026 * i, 0.2)
        if k < 0.02:
            continue
        young = 0.55 + 0.45 * plant.g
        size *= young
        reach = (0.05 + 0.41 * (i % 7) / 7) * (0.5 + 0.5 * k) * young
        top = np.array(
            [
                math.cos(a) * reach,
                math.sin(a) * reach,
                SOIL + (0.14 + 0.26 * tilt / 1.5) * k * young,
            ]
        )
        top = plant.blow(top)
        foot = np.array([math.cos(a) * 0.06, math.sin(a) * 0.06, SOIL])
        plant.tube(
            [foot, foot * 0.4 + top * 0.6 + [0, 0, 0.05 * k], top], 0.013, 0.010, rgb("#8fae55")
        )
        blade(
            top, polar(a, 0.12), UP + polar(a) * 0.55, size * k, 0.5 * (i > 18) + 0.15, seed, 0.95
        )
    lengths = [1.0, 0.72, 0.94, 0.62, 0.84, 1.05, 0.7, 0.9, 0.8]
    for i, want in enumerate(lengths):  # the vines, over the rim and down, not before the logo
        a = -math.pi / 2 + [-1.18, 1.05, 1.42, -0.95, 1.85, -1.9, 1.24, 2.5, -2.6][i]
        start = 0.30 + 0.05 * i
        late = i in (2, 5, 6)
        grown = ease((plant.g - start) / (1.02 - start)) * (0.80 if late else 0.86)
        grown += plant.sig * (0.42 if late else 0.22)
        n = 34
        path = [np.array([math.cos(a) * 0.15, math.sin(a) * 0.15, SOIL + 0.05])]
        wig = rng.random() * 6
        heading, _z = 0.0, 0.0
        seeds = rng.integers(1000, 9999, n)
        total = min(0.98, (0.40 + 0.72 * want) * grown)
        for j in range(1, n + 1):
            s = total * j / n
            over = ease((s - 0.10) / 0.30)
            out = (1 - over) * 1.0 + 0.10
            step = total / n
            heading = a + 0.35 * math.sin(s * 5 + wig)
            path.append(
                path[-1]
                + np.array(
                    [math.cos(heading) * out, math.sin(heading) * out, 0.45 * (1 - over) - over]
                )
                * step
            )
        if total < 0.05:
            continue
        path = plant.blow(np.array(path), 0.8)
        plant.tube(path, 0.013, 0.006, rgb("#7f9d48"), rgb("#b5cf6e"))
        count = int(1 + total / 0.105)
        for m in range(1, count + 1):
            at = m / count
            j = min(n, max(1, int(at * n)))
            size = (0.225 - 0.11 * at**1.6) * min(1, total * 2.2)
            side = 1 if m % 2 else -1
            here = path[j]
            down = unit(path[min(n, j + 1)] - path[j - 1])
            q = polar(a)
            across = np.array([-math.sin(a), math.cos(a), 0]) * side
            stalk = here + (across * 0.055 + q * 0.055 + UP * 0.02) * min(1, total * 2)
            plant.tube([here, (here + stalk) / 2 + UP * 0.012, stalk], 0.007, 0.006, rgb("#93b255"))
            blade(
                stalk,
                unit(across * 0.75 + down * 0.75 + q * 0.30),
                q + UP * 0.35,
                size,
                0.15 + 0.75 * at**2,
                int(seeds[m % n]),
                0.45,
            )


def spider(plant):
    pot(plant)
    seedling(plant, rgb("#a9cf6d"), to=0.42)
    plant.seeded()
    rng = plant.rng

    def paint(tone):
        def colour(U, V):
            edge = rgb("#3f8a3a") * tone
            out = mix(np.broadcast_to(rgb("#f0f0c4"), (*U.shape, 3)), edge, (np.abs(V) - 0.36) * 7)
            return mix(out, edge, np.clip((U - 0.9) * 9, 0, 1) * 0.6)

        return colour

    def tuft(at, count, length, open_, seed, flat=0.0, order=None):
        q = np.random.default_rng(seed)
        for i in range(count):
            a, rise, L, tone, tw = (
                i * 2.4 + q.normal(0, 0.25),
                q.uniform(0.45, 2.3),
                q.uniform(0.7, 1.08),
                q.uniform(0.8, 1.2),
                q.normal(0, 0.25),
            )
            k = open_ if order is None else order(i)
            if k < 0.02:
                continue
            if order:  # short at the front, so that none hangs over the logo
                L *= 1 - 0.56 * ease((0.85 - abs(math.remainder(a + math.pi / 2, math.tau))) / 0.35)
            rise = rise * (1 - 0.6 * flat)
            if plant.phase is not None:
                a += 0.035 * math.sin(plant.phase + i)
                rise *= 1 + 0.05 * math.sin(plant.phase + i * 0.7)
            root = np.asarray(at) + polar(a) * 0.05 * length
            plant.leaf(
                root,
                polar(a, rise),
                UP,
                length * L * k,
                0.062 * (0.55 + 0.45 * length),
                strap,
                paint(tone),
                bend=(1.5 + 0.55 * rise) * (0.55 + 0.45 * k),
                fold=0.55,
                nu=26,
                nv=9,
                twist=tw,
            )

    tuft(
        [0, 0, SOIL],
        58,
        1.02,
        1,
        41,
        order=lambda i: (
            plant.born(0.13 + 0.0125 * i, 0.26) * (0.62 + 0.38 * ease((plant.g - 0.2) / 0.7))
        ),
    )
    runners = [
        (-1.25, 0.95, 1),
        (1.42, 0.80, 0),
        (0.88, 1.10, 2),
        (-0.78, 0.62, 3),
        (1.75, 0.98, 4),
        (-2.05, 0.75, 5),
    ]
    for i, (b, drop, rank) in enumerate(runners):
        a = -math.pi / 2 + b
        k = max(
            ease((plant.g - 0.80 - 0.03 * rank) / 0.24) * (0.75 if rank < 3 else 0),
            ease(plant.sig * 1.7 - 0.13 * rank),
        )
        rng.random(3)
        if k < 0.03:
            continue
        # A cream stem arches out and hangs; little plants open at its end.
        s = np.linspace(0, 1, 26)
        out = 0.10 + 0.56 * np.sin(np.clip(s * k * 1.9, 0, math.pi / 2))
        high = (
            SOIL
            + 0.05
            + 0.34 * np.sin(np.clip(s * k * 2.3, 0, math.pi * 0.62))
            - drop * np.clip(s * k - 0.28, 0, 1) ** 1.25 * 1.35
        )
        path = plant.blow(np.stack([math.cos(a) * out, math.sin(a) * out, high], -1), 1.3)
        plant.tube(path, 0.010, 0.006, rgb("#c9cf86"), rgb("#e2e2a8"))
        tuft(path[-1], 15, 0.30 * ease(k * 1.2), 1, 70 + i, flat=0.35)
        if k > 0.7:
            tuft(path[16], 9, 0.18 * ease((k - 0.7) / 0.3), 1, 90 + i, flat=0.3)
            for m in range(3):
                plant.tube(
                    [path[-1], path[-1] + [0.02 * (m - 1), 0.01, -0.05 * k]],
                    0.006,
                    0.002,
                    rgb("#e9e4c4"),
                )


def prayer(plant):
    pot(plant)
    seedling(plant, rgb("#7fb35c"))
    plant.seeded()
    rng = plant.rng

    def paint(tone, young):
        def colour(U, V):
            A = np.abs(V)
            wave = np.mod(U * 7.5 - 2.1 * A, 1)
            out = mix(
                np.broadcast_to(rgb("#3c8a41") * tone, (*U.shape, 3)),
                rgb("#79b858"),
                0.5 * A * (1 - U),
            )
            blotch = np.clip(1.35 - 6.5 * (A - 0.36) ** 2 * 4, 0, 1) * np.clip(
                np.sin(math.pi * wave) * 1.9 - 0.55, 0, 1
            )
            out = mix(
                out,
                rgb("#16341f"),
                0.88 * blotch * np.clip(U * 8, 0, 1) * np.clip((1 - U) * 7, 0, 1),
            )
            out = mix(out, rgb("#c4e28d"), 0.85 * np.exp(-((A / 0.13) ** 2)))
            vein = np.maximum(
                np.exp(-((A / 0.035) ** 2)),
                np.exp(-((np.minimum(wave, 1 - wave) / 0.075) ** 2)) * (A > 0.03),
            )
            out = mix(out, rgb("#d0304a"), 0.92 * vein)
            return mix(out, rgb("#a9d47c"), young * 0.4)

        return colour

    lift = plant.sig  # the leaves rise together, as in the evening
    n = 40
    for i in range(n):
        ring = i / n
        a, wob, size, tone, seed = (
            i * 2.4 + rng.normal(0, 0.16),
            rng.normal(0, 0.12),
            rng.uniform(0.34, 0.44),
            rng.uniform(0.85, 1.15),
            rng.random(),
        )
        k = plant.born(0.12 + 0.70 * ring**0.8, 0.20)
        if k < 0.02:
            continue
        inner = i % 5 / 5
        reach = (
            (0.50 - 0.40 * inner) * (0.55 + 0.45 * k) * (0.62 + 0.38 * ease((plant.g - 0.2) / 0.7))
        )
        high = (0.12 + 0.52 * inner + 0.10 * seed) * (0.15 + 0.85 * k)
        tip = np.array([math.cos(a) * reach, math.sin(a) * reach, SOIL + high])
        tip = plant.blow(tip + UP * 0.08 * lift)
        foot = polar(a) * 0.07 + UP * SOIL
        plant.tube(
            [foot, foot * 0.35 + tip * 0.65 + UP * 0.03, tip],
            0.012,
            0.009,
            rgb("#8d5a4c"),
            rgb("#8fae5c"),
        )
        sway = 0 if plant.phase is None else 0.09 * math.sin(plant.phase + i * 0.9)
        rise = -0.10 + 0.42 * inner + wob + sway + lift * (0.75 + 0.5 * seed)
        plant.leaf(
            tip,
            polar(a, rise),
            UP * (1 - 0.35 * lift)
            + polar(a) * (0.35 - 0.95 * lift)
            + np.array([0, -0.75, 0]) * (1 - 0.6 * lift),
            size * k,
            size * 0.68 * k,
            oval,
            paint(tone, 1 - k),
            bend=0.55 * (1 - 0.6 * lift),
            fold=0.10 + 0.22 * lift,
            veins=0.006,
            vein_n=7,
            nu=46,
            nv=33,
        )
    for i in range(9):  # new leaves, still rolled, then opening
        a, h = i * 2.1 + 0.5, rng.uniform(0.62, 0.86)
        k = ease(plant.sig * 1.8 - 0.09 * i)
        if k < 0.03:
            continue
        top = plant.blow(
            np.array([math.cos(a) * 0.17, math.sin(a) * 0.17, SOIL + h * (0.5 + 0.4 * k)])
        )
        plant.tube(
            [[0, 0, SOIL + 0.05], top * [0.6, 0.6, 1] - UP * 0.12, top],
            0.011,
            0.008,
            rgb("#9a6a55"),
            rgb("#a9c873"),
        )
        rolled = max(0.0, 1 - 1.5 * ease(k - 0.25 + 0.05 * (i % 3)))
        plant.leaf(
            top,
            polar(a, 1.9),
            polar(a) * -1 + UP * 0.3,
            0.33 * k,
            0.21 * k,
            oval,
            paint(1.15, 0.7),
            bend=0.3,
            fold=0.3,
            roll=rolled,
            nu=40,
            nv=25,
        )


def peperomia(plant):
    pot(plant)
    seedling(plant, rgb("#6eae4e"))
    plant.seeded()
    rng, g = plant.rng, plant.g

    def paint(young, tone):
        base = mix(rgb("#164f24"), rgb("#86c244"), young) * tone

        def colour(U, V):
            out = mix(
                np.broadcast_to(base, (*U.shape, 3)),
                rgb("#4f9a48"),
                0.35 * np.exp(-((V / 0.10) ** 2)),
            )
            return mix(out, rgb("#b8d987"), 0.55 * np.clip((np.abs(V) - 0.93) * 14, 0, 1))

        return colour

    for i in range(17):
        a, tilt, tall, off = (
            i * 2.4 + 0.3,
            0.18 + 0.75 * (i % 6) / 6,
            rng.uniform(0.62, 0.98),
            rng.random(),
        )
        t0 = 0.08 + 0.035 * i
        grown = ease((g - t0) / 0.46)
        extra = ease(plant.sig * 1.4 - 0.4 * off)
        noise = rng.random((9, 3))
        if grown < 0.02:
            continue
        length = tall * (0.34 + 0.52 * grown) * (1.08 - 0.42 * tilt) + 0.10 * extra
        lean = unit([math.cos(a) * tilt, math.sin(a) * tilt, 1])
        foot = polar(a) * (0.05 + 0.16 * tilt) + UP * SOIL
        s = np.linspace(0, 1, 12)[:, None]
        path = plant.blow(foot + lean * length * s + polar(a) * 0.10 * tilt * s**2)
        plant.tube(path, 0.021, 0.014, rgb("#7a8f45"), rgb("#a5c265"))
        nodes = 7
        for m in range(2):  # the youngest pair, so that no stem ends bare
            q = a + 1.1 + m * math.pi
            plant.leaf(
                path[-1],
                polar(q, 0.9),
                UP + polar(q) * 0.3,
                0.13 * min(1, 2.2 * grown),
                0.10 * min(1, 2.2 * grown),
                round_leaf,
                paint(0.7, 1.1),
                bend=0.3,
                fold=-0.10,
                part="gloss",
            )
        for j in range(nodes + 2):
            fresh = j >= nodes
            k = extra if fresh else ease((grown - 0.62 * (j - 1) / nodes) / 0.26)
            if k < 0.03:
                continue
            at = path[min(11, 2 + int(9 * min(j, nodes) / nodes))]
            for m in range(3 if fresh else 1 + (j > 2)):
                q = a + j * 2.4 + m * 2.1 + 0.5 * noise[j][0]
                top = min(1.0, j / nodes)
                L = (0.265 - 0.05 * top + 0.05 * noise[j][1]) * k * (0.72 if fresh else 1)
                go = polar(q, 0.22 + 0.75 * top + (0.5 if fresh else 0))
                stalk = at + go * 0.045 * k
                plant.tube([at, stalk], 0.010, 0.009, rgb("#8fa850"))
                plant.leaf(
                    stalk,
                    go,
                    UP + polar(q) * 0.25,
                    L,
                    L * 0.84,
                    round_leaf,
                    paint(
                        (0.85 if fresh else 0.10 + 0.28 * top * noise[j][2]),
                        0.85 + 0.35 * noise[j][2],
                    ),
                    bend=0.42,
                    fold=-0.10,
                    part="gloss",
                    nu=18,
                    nv=15,
                )


def hibiscus(plant):
    pot(plant)
    seedling(plant, rgb("#5fa548"), to=0.46)
    plant.seeded()
    g = plant.g
    toothed = saw(ovate, 7, 0.20)
    tips = {}

    def paint(young, tone):
        base = mix(rgb("#1d5427"), rgb("#6fb045"), young) * tone

        def colour(U, V):
            rib = 0.6 * np.exp(-((V / 0.05) ** 2)) + 0.32 * np.exp(
                -(((np.mod(U * 5 - 1.7 * np.abs(V), 1) - 0.5) / 0.09) ** 2)
            )
            return mix(np.broadcast_to(base, (*U.shape, 3)), rgb("#9cc974"), rib)

        return colour

    def shoot(root, heading, length, t0, t1, depth, nodes, key):
        rng = np.random.default_rng((plant.seed, key))
        grown = ease((g - t0) / (t1 - t0))
        bend = rng.normal(0, 0.10, 3)
        kids = rng.random((nodes, 4))
        if grown < 0.02:
            return None
        s = np.linspace(0, 1, 14)[:, None]
        path = plant.blow(
            root
            + unit(heading) * length * grown * s
            + (bend + UP * 0.15 * depth) * length * grown * s**2
        )
        r = (0.034, 0.020, 0.012)[depth] * (0.4 + 0.6 * grown)
        plant.tube(
            path, r, r * 0.45, rgb("#6d4b35") if g > 0.35 else rgb("#6f8a45"), rgb("#6f7f42")
        )
        for i, (a, b, c, d) in enumerate(kids):
            k = (i + 1) / nodes
            open_ = ease((grown - 0.88 * k) / 0.16)
            if open_ < 0.03 or (depth == 0 and k < 0.35 and g > 0.6):
                continue
            at = path[int(min(1, k / grown) * 13)]
            for m in range(2 if k > 0.45 else 1):
                q = i * 2.4 + a + m * 2.6 + root[0] * 9
                go = polar(q, 0.35 + 0.5 * k)
                L = (0.225 + 0.10 * b) * (1.05 - 0.25 * k) * open_
                stalk = at + go * 0.07 * open_
                plant.tube([at, stalk], 0.007, 0.006, rgb("#86a052"))
                plant.leaf(
                    stalk,
                    unit(go * [1, 1, 0.4]),
                    UP + polar(q) * 0.4,
                    L,
                    L * 0.70,
                    toothed,
                    paint(max(0, k - 0.6) * 1.6 * c, 0.85 + 0.4 * d),
                    bend=0.85,
                    fold=0.22,
                    part="gloss",
                    veins=0.008,
                    vein_n=5,
                    nu=24,
                    nv=15,
                )
        if grown > 0.75:
            tips[key] = (path[-1], unit(path[-1] - path[-3]))
        return path

    main = shoot(np.array([0, 0, SOIL]), [0.03, 0, 1], 0.86, 0.05, 0.82, 0, 9, 0)
    if main is not None:
        for i in range(10):
            a = i * 2.4 + 0.9
            got = shoot(
                main[2 + i],
                polar(a, 0.9 + 0.10 * i),
                0.72 - 0.036 * i,
                0.24 + 0.038 * i,
                0.74 + 0.024 * i,
                1,
                6,
                10 + 10 * i,
            )
            if got is None:
                continue
            t0, t1 = 0.50 + 0.025 * i, 0.94 + 0.005 * i
            shoot(got[7], polar(a + 1.0, 1.1), 0.36, t0, t1, 2, 4, 11 + 10 * i)

    def flower(at, face, size, k):
        """A bud that opens: five ruffled petals and the long column in the middle."""
        face = unit(face)
        side = unit(np.cross(face, [0.2, 0.1, 0.97]))
        other = np.cross(face, side)
        plant.blob(at, 0.030 + 0.012 * k, rgb("#5f9440"), "leaf")
        spread = 0.18 + 1.15 * k
        for i in range(5):
            q = i * 2 * math.pi / 5 + 0.3
            out = side * math.cos(q) + other * math.sin(q)
            go = unit(face * math.cos(spread) + out * math.sin(spread))
            up = unit(face * math.sin(spread) - out * math.cos(spread) + 0.12 * np.cross(face, out))

            def colour(U, V):
                shade = mix(np.broadcast_to(rgb("#b3071c"), (*U.shape, 3)), rgb("#d81a30"), U**1.5)
                shade = mix(shade, rgb("#3d0312"), np.exp(-((U / 0.24) ** 2)))
                return mix(shade, rgb("#8a0616"), 0.32 * (0.5 + 0.5 * np.cos(V * 30)) * (1 - U))

            plant.leaf(
                at + face * 0.02,
                go,
                up,
                size * (0.55 + 0.45 * k),
                size * (0.35 + 0.72 * k),
                petal,
                colour,
                bend=0.55 * k,
                fold=0.10,
                ripple=0.050 * k,
                waves=2.5,
                part="petal",
                nu=22,
                nv=21,
            )
        if k > 0.35:
            end = at + face * size * 1.05 * k + UP * 0.02
            plant.tube(
                [at, (at + end) / 2, end],
                0.010,
                0.007,
                rgb("#e8607a"),
                rgb("#f6b0a0"),
                part="petal",
            )
            for i in range(26):
                q, t = i * 2.4, 0.55 + 0.45 * i / 26
                plant.blob(
                    at + (end - at) * t + (side * math.cos(q) + other * math.sin(q)) * 0.026,
                    0.0085,
                    rgb("#ffd45c"),
                )

    # Those facing the viewer flower first, so that the picture shows them. The full plant
    # decides where, so that a flower stays on its stem while the rest still grows.
    def pick(tips, first=()):
        order = sorted(tips, key=lambda n: tips[n][0][1] - 0.25 * tips[n][0][2])
        chosen = []
        for n in [*(n for n in first if n in tips), *(n for n in order if n not in first)]:
            if all(np.linalg.norm(tips[n][0] - tips[m][0]) > 0.30 for m in chosen):
                chosen.append(n)
        return chosen[:8]

    plant.tips = tips
    if plant.sig <= 0:
        return
    if g < 1:
        full = Plant(plant.seed, 1.0, 0.0, None)
        hibiscus(full)
        finals = pick(full.tips)
    else:
        finals = pick(tips)
    for n in pick(tips, finals):
        at, way = tips[n]
        i = finals.index(n) if n in finals else len(finals)
        k = ease(plant.sig * 1.9 - 0.17 * i)
        flower(
            at + way * 0.03,
            way * 0.5 + np.array([0.0, -1.0, 0.15]) + polar(math.atan2(at[1], at[0])) * 0.5,
            0.225,
            max(0.02, k),
        )


SPECIES = {
    "tulsi": (tulsi, 11),
    "pothos": (pothos, 12),
    "spider": (spider, 13),
    "prayer": (prayer, 14),
    "peperomia": (peperomia, 15),
    "hibiscus": (hibiscus, 16),
}
# The size of a plant at the very start of its growth. The pothos hangs over its pot, so it
# makes its own crown smaller instead.
YOUNG = {"tulsi": 0.55, "spider": 0.62, "prayer": 0.62, "peperomia": 0.55, "hibiscus": 0.55}
STAGES = (0.02, 0.25, 0.48, 0.76, 1.0)

# How far each plant has grown on day 1 (a seed) to day 30 (full size). The days are spaced
# by how much the picture changes, not evenly, so that every day looks different from the last.
DAYS = {
    "tulsi": (
        0.020,
        0.162,
        0.210,
        0.253,
        0.291,
        0.326,
        0.358,
        0.392,
        0.418,
        0.442,
        0.465,
        0.487,
        0.510,
        0.534,
        0.554,
        0.574,
        0.595,
        0.615,
        0.633,
        0.652,
        0.676,
        0.703,
        0.732,
        0.763,
        0.796,
        0.832,
        0.871,
        0.911,
        0.953,
        1.000,
    ),
    "pothos": (
        0.020,
        0.121,
        0.156,
        0.191,
        0.219,
        0.242,
        0.263,
        0.282,
        0.300,
        0.321,
        0.346,
        0.368,
        0.386,
        0.403,
        0.427,
        0.460,
        0.492,
        0.527,
        0.561,
        0.590,
        0.619,
        0.659,
        0.696,
        0.733,
        0.772,
        0.814,
        0.853,
        0.891,
        0.935,
        1.000,
    ),
    "spider": (
        0.020,
        0.145,
        0.198,
        0.241,
        0.279,
        0.317,
        0.349,
        0.375,
        0.399,
        0.423,
        0.445,
        0.464,
        0.487,
        0.512,
        0.539,
        0.567,
        0.594,
        0.622,
        0.657,
        0.688,
        0.720,
        0.752,
        0.784,
        0.816,
        0.852,
        0.892,
        0.924,
        0.948,
        0.972,
        1.000,
    ),
    "prayer": (
        0.020,
        0.132,
        0.163,
        0.193,
        0.219,
        0.241,
        0.262,
        0.280,
        0.296,
        0.310,
        0.325,
        0.342,
        0.361,
        0.378,
        0.396,
        0.419,
        0.445,
        0.473,
        0.504,
        0.538,
        0.571,
        0.616,
        0.668,
        0.718,
        0.773,
        0.828,
        0.867,
        0.904,
        0.943,
        1.000,
    ),
    "peperomia": (
        0.020,
        0.120,
        0.152,
        0.185,
        0.217,
        0.248,
        0.271,
        0.293,
        0.314,
        0.332,
        0.349,
        0.365,
        0.382,
        0.400,
        0.418,
        0.437,
        0.457,
        0.479,
        0.502,
        0.528,
        0.559,
        0.597,
        0.643,
        0.692,
        0.747,
        0.809,
        0.875,
        0.917,
        0.952,
        1.000,
    ),
    "hibiscus": (
        0.020,
        0.173,
        0.226,
        0.277,
        0.323,
        0.363,
        0.398,
        0.426,
        0.455,
        0.479,
        0.500,
        0.520,
        0.539,
        0.557,
        0.575,
        0.594,
        0.611,
        0.627,
        0.643,
        0.660,
        0.702,
        0.727,
        0.753,
        0.782,
        0.814,
        0.848,
        0.880,
        0.912,
        0.945,
        1.000,
    ),
}


def signature(species, g):
    """How much of its signature a plant shows by itself: it comes in over the last days. The
    prayer plant keeps its leaves open to show their pattern, and lifts them at the milestone."""
    return (0.22 if species == "prayer" else 0.62) * ease((g - 0.80) / 0.20)


def make(species, g, sig=0.0, wind=None, dry=0.0):
    build, seed = SPECIES[species]
    plant = Plant(seed, g, sig, wind, dry=dry, kind=species)
    build(plant)
    if species in YOUNG:
        plant.rise(YOUNG[species])
    return plant.parts

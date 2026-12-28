"""The soundtrack, made from nothing but arithmetic and the voice clips: score, effects, mix."""

import json
import pathlib
import wave

import numpy as np
from scipy.signal import butter, fftconvolve, sosfilt, sosfiltfilt

HERE = pathlib.Path(__file__).parent
OUT = HERE.parents[1] / "data" / "film"
R = 48000
rng = np.random.default_rng(7)
TT = json.loads((HERE / "page" / "times.js").read_text().removeprefix("const TT="))
EV = json.loads((OUT / "ev.json").read_text())
B = TT["beat"]
DUR = TT["dur"]
N = int(R * DUR)
st = TT["st"]


def V(k):
    return TT["v"][k][0]


def E(k):
    return TT["v"][k][1]


ks = list(st)


def nx(k):
    return st[ks[ks.index(k) + 1]] if k != "end" else DUR


def bus():
    return np.zeros((N + R * 5, 2))


mus, drm, fx, amb, vo = bus(), bus(), bus(), bus(), bus()


def put(b, x, t, v=1, pan=0):
    i = int(t * R)
    if i < 0:
        x = x[-i:]
        i = 0
    if i >= N:
        return
    x = x[: len(b) - i]
    b[i : i + len(x), 0] += x * v * np.cos((pan + 1) * np.pi / 4) * 1.2
    b[i : i + len(x), 1] += x * v * np.sin((pan + 1) * np.pi / 4) * 1.2


def flt(x, k, f, o=2):
    return sosfilt(butter(o, f, k, fs=R, output="sos"), x)


def tt(d):
    return np.arange(int(d * R)) / R


def hz(m):
    return 440 * 2 ** ((m - 69) / 12)


def veena(m, d=1.6, v=1, slide=None, vib=0.16, bright=1.0):
    """A plucked string with frets and gamaka.

    Harmonics die one by one, and a buzz swells just after the pluck."""
    t = tt(d + 0.25)
    semi = np.zeros_like(t)
    if slide:
        for at, frm, ln in slide:
            k = np.clip((t - at) / ln, 0, 1)
            semi += (
                np.where(t < at + ln, frm * (1 - (3 * k * k - 2 * k**3)), 0)
                if at == 0
                else frm * np.sin(np.pi * np.clip((t - at) / ln, 0, 1))
            )
    semi += vib * np.sin(2 * np.pi * 5.6 * t) * np.clip((t - 0.16) / 0.25, 0, 1)
    f = hz(m) * 2 ** (semi / 12)
    ph = 2 * np.pi * np.cumsum(f) / R
    x = np.zeros_like(t)
    for k in range(1, 20):
        if hz(m) * k > 9000:
            break
        a = (
            abs(np.sin(np.pi * k * 0.17))
            / k ** (1.0 / bright)
            * np.exp(-t * (1.0 + 0.34 * k) * (1.5 / max(d, 0.6)) ** 0.5)
        )
        if k > 3:
            a = a * (0.55 + 1.5 * np.exp(-(((t - 0.07) / 0.09) ** 2)))
        x += a * np.sin(k * ph * (1 + 0.00009 * k * k) + k)
    n = rng.normal(size=len(t)) * np.exp(-t * 170)
    x += flt(n, "band", [900, 3800]) * 0.5
    x += 0.10 * np.sin(2 * np.pi * 118 * t) * np.exp(-t * 26)
    x *= np.minimum(1, t * 900) * np.clip((d + 0.25 - t) / 0.2, 0, 1)
    return x * v * 0.5


def thom(v=1, f=78):
    t = tt(0.55)
    return (
        np.sin(2 * np.pi * (f * t + f * 0.55 * (1 - np.exp(-t * 22)) / 22)) * np.exp(-t * 7.5) * v
    )


def tha(v=1, f=410):
    t = tt(0.16)
    x = sum(
        np.sin(2 * np.pi * f * r * t) * np.exp(-t * z) * a
        for r, z, a in ((1, 34, 1), (2.02, 46, 0.6), (3.05, 60, 0.35))
    )
    return (
        x * 0.6 + flt(rng.normal(size=len(t)), "band", [1500, 6000]) * np.exp(-t * 110) * 0.8
    ) * v


def dhi(v=1):
    t = tt(0.3)
    return (
        (np.sin(2 * np.pi * 196 * t) + 0.5 * np.sin(2 * np.pi * 392 * t))
        * np.exp(-t * 14)
        * v
        * 0.7
    )


def shk(v=1):
    t = tt(0.06)
    return flt(rng.normal(size=len(t)), "high", 6500) * np.exp(-t * 70) * v


def clap(v=1):
    t = tt(0.22)
    n = flt(rng.normal(size=len(t)), "band", [900, 4200])
    return (
        n
        * (
            np.exp(-t * 30)
            + sum(np.where(t > q, np.exp(-(t - q) * 160), 0) for q in (0, 0.011, 0.023))
        )
        * 0.55
        * v
    )


def pad(ms, d, v=1, cut=900):
    t = tt(d)
    x = 0
    for m in ms:
        for c in (-0.07, 0.0, 0.08):
            ph = 2 * np.pi * hz(m + c) * t + rng.random() * 6
            x = x + sum(np.sin(k * ph) / k**1.3 for k in range(1, 7))
    x = flt(x, "low", cut)
    return x / len(ms) * 0.12 * v * np.minimum(1, t / 0.5) * np.minimum(1, (d - t) / 0.5)


def tanpura(d, v=1, root=50):
    out = np.zeros(int((d + 3) * R))
    i = 0
    for q in np.arange(0, d, B * 1.0):
        x = veena([root - 5, root, root, root - 12][i % 4], 2.4, 0.5, vib=0, bright=1.35)
        j = int(q * R)
        out[j : j + len(x)] += x[: len(out) - j]
        i += 1
    return out * v


def flute(m, d, v=1, frm=0, vib=0.28):
    """A bansuri-like tone: a soft reed of air, a slide into the note, vibrato that opens late."""
    t = tt(d)
    semi = frm * np.exp(-t * 13) + vib * np.sin(2 * np.pi * 5.1 * t) * np.clip(
        (t - 0.28) / 0.5, 0, 1
    )
    ph = 2 * np.pi * np.cumsum(hz(m) * 2 ** (semi / 12)) / R
    x = np.sin(ph) + 0.32 * np.sin(2 * ph + 0.4) + 0.12 * np.sin(3 * ph) + 0.04 * np.sin(4 * ph)
    air = flt(rng.normal(size=len(t)), "band", [hz(m) * 1.6, min(hz(m) * 5, 15000)]) * 0.13
    en = (
        np.clip(t / 0.09, 0, 1)
        * np.clip((d - t) / 0.22, 0, 1)
        * (0.86 + 0.14 * np.sin(2 * np.pi * 5.1 * t + 1) * np.clip((t - 0.3) / 0.5, 0, 1))
    )
    return (x + air * (1 + 2 * np.exp(-t * 16))) * en * v * 0.24


def strings(ms, d, v=1, cut=1700, at=0.7, rl=0.9):
    t = tt(d)
    x = np.zeros_like(t)
    for m in ms:
        for c in (-0.09, -0.03, 0.05, 0.1):
            ph = (
                2 * np.pi * hz(m + c) * t
                + rng.random() * 6
                + 0.05 * np.sin(2 * np.pi * (4.6 + rng.random()) * t)
            )
            x += sum(np.sin(k * ph) / k**1.15 for k in range(1, 9))
    return (
        flt(x, "low", cut)
        / len(ms)
        * 0.085
        * v
        * np.clip(t / at, 0, 1) ** 1.4
        * np.clip((d - t) / rl, 0, 1)
    )


def taiko(v=1):
    t = tt(1.3)
    return (
        np.sin(2 * np.pi * (52 * t + 34 * (1 - np.exp(-t * 16)) / 16)) * np.exp(-t * 3.6)
        + flt(rng.normal(size=len(t)), "low", 420) * np.exp(-t * 15) * 0.9
    ) * v


MO = [0, 2, 4, 7, 9]
SD = [0, 3, 5, 7, 10]
Dn = 62


def sc(s, i):
    return Dn + s[i % 5] + 12 * (i // 5)


def line(notes, a, b, scale=MO, lvl=0.8, inst="v", pan=0.12, oct=0, unit=B / 2):
    for s0, deg, ln in notes:
        t = a + s0 * unit
        m = sc(scale, deg) + oct
        d = ln * unit
        if t >= b - 0.06:
            continue
        if inst == "f":
            put(
                mus,
                flute(m, min(d * 1.08 + 0.12, b - t + 0.8), 1, -1.6 if ln > 1 else -0.5),
                t,
                lvl,
                pan,
            )
        else:
            put(
                mus,
                veena(
                    m,
                    d + 0.5,
                    0.95,
                    slide=[(0, -2 if deg % 5 in (1, 4) else -1.2, 0.08)] if ln > 1 else None,
                    vib=0.2 if ln > 2 else 0.12,
                ),
                t,
                lvl,
                pan,
            )


def groove(a, b, lvl=1, full=True, claps=True):
    n = int(round((b - a) / B * 4))
    for i in range(n):
        t = a + i * B / 4 + (0 if i % 2 == 0 else B * 0.035)
        q = i % 16
        if q in ((0, 6, 10) if full else (0, 10)):
            put(drm, thom(0.95), t, 0.6 * lvl)
        if q in (4, 12) and claps:
            put(drm, clap(0.75), t, 0.34 * lvl, 0.1)
        if q in ((2, 3, 7, 9, 11, 14, 15) if full else (3, 7, 11, 14)):
            put(drm, tha(0.6 if q % 2 else 0.8, 430 if q % 3 else 520), t, 0.22 * lvl, -0.3)
        if q in (5, 8, 13):
            put(drm, dhi(0.7), t, 0.26 * lvl, 0.25)
        if full or i % 2 == 0:
            put(drm, shk(0.5 if i % 2 else 0.8), t, 0.13 * lvl, 0.4)


def chords(a, b, seq, lvl=1, cut=1400, bar=4):
    n = int(np.ceil((b - a) / (bar * B) - 1e-6))
    for i in range(n):
        t = a + i * bar * B
        d = min(bar * B, b - t)
        c = seq[i % len(seq)]
        put(
            mus,
            strings([m for m in c] + [c[0] + 24], d + 0.7, 1, cut),
            t,
            1.0 * lvl,
            (-1) ** i * 0.12,
        )
        put(mus, pad(c[:3], d + 0.4, 1, 700), t, 0.7 * lvl)
        put(mus, veena(c[0], 2.0, 1, vib=0, bright=0.8), t, 0.6 * lvl)


D_ = [50, 57, 62, 66]
Bm = [47, 54, 59, 62]
G_ = [43, 50, 59, 62]
A_ = [45, 52, 57, 61]


def section(ids, seq, mel, lvl=1, full=True, claps=True, cut=1400, inst="v", mlv=0.72, oct=0):
    a, b = st[ids[0]], nx(ids[-1])
    chords(a, b, seq, lvl, cut)
    groove(a, b, lvl, full, claps) if full is not None else 0
    n = 0
    while a + n * 8 * B < b - 0.1:
        line(mel[n % len(mel)], a + n * 8 * B, b, MO, mlv, inst, oct=oct)
        n += 1


# --- the score, in eight movements ---
# 1 the languages: a run that climbs, over a drone that opens
put(mus, strings([38, 50, 57], st["tag"] + 0.3, 1, 900, 1.6, 0.3), 0, 1.3)
tk = [e for e in EV if e[0] == "tick"]
for i, e in enumerate(tk):
    put(
        mus,
        veena(sc(MO, i // 2 - 3 + (i % 2) * 2), 0.5, 0.8, vib=0, bright=1.15),
        e[1] + 0.1,
        0.5 + 0.012 * i,
        (i % 5 - 2) * 0.18,
    )
# 2 the line: Koodu's theme, first time. S . P D S' ' D P G
TH = [(0, 5, 2), (2, 8, 1), (3, 9, 1), (4, 10, 3), (7, 9, 1), (8, 8, 2), (10, 7, 2)]
a, b = st["tag"], st["team"]
chords(a, b, [D_, G_], 1.0, 1500)
line(TH, a, b, lvl=0.8)
line([(0, 5, 4), (4, 7, 4), (8, 8, 4)], a, b, lvl=0.5, inst="f", pan=-0.25)
groove(b - 2 * B, b, 0.6, False, False)
# 3 the team
groove(st["team"], st["p"] - 0.3, 1.0)
line(
    [(0, 5, 1), (1, 7, 1), (2, 8, 1), (3, 7, 1), (4, 10, 2), (6, 9, 1)],
    st["team"],
    st["p"],
    lvl=0.8,
)
put(mus, strings([50, 57, 62, 66], st["p"] - st["team"], 1, 1500, 0.2, 0.4), st["team"], 0.8)
# 4 alone: drone, one flute, room for the rain
a, b = st["p"], st["sol"]
put(mus, tanpura(b - a - 1.6, 0.62), a + 0.1, 0.55)
put(mus, strings([38, 45, 50], b - a + 0.2, 1, 520, 2, 1.2), a, 1.5)
put(mus, strings([50, 53, 57], E("p2") - V("p2") + 0.8, 1, 800, 1.4, 1), V("p2") - 0.3, 1.0)
for q, n, ln, s in [
    (0.15, 5, 1.6, -2),
    (1.9, 3, 1.2, 1.6),
    (3.3, 2, 1.4, 0),
    (V("p2") - a + 0.1, 5, 1.0, -2),
    (V("p2") - a + 1.2, 6, 0.9, -1),
    (V("p2") - a + 2.2, 5, 0.7, 1),
    (V("p2") - a + 2.95, 3, 1.2, 2),
    (V("p3") - a + 0.3, 2, 1.1, 1.5),
    (V("p3") - a + 1.35, 0, 1.6, 2),
]:
    put(mus, flute(sc(SD, n) + (0 if n > 2 else 0), ln, 1, s, 0.36), a + q, 0.62, -0.15)
for q, n in [(1.2, 0), (2.9, 5), (V("p2") - a + 0.7, 3), (V("p2") - a + 2.6, 2)]:
    put(mus, veena(sc(SD, n) - 12, 2.0, 0.8, slide=[(0.35, 0.8, 0.4)], vib=0.3), a + q, 0.5, 0.3)
# 5 the nest: the theme, whole
a, b = st["sol"], st["onb"]
put(drm, taiko(), a, 1.0)
put(drm, taiko(0.8), a + 4 * B, 0.7)
chords(a, b, [D_, G_, A_], 1.45, 2400)
line(TH, a + 0.0, b, lvl=0.75)
line(
    [(0, 10, 3), (3, 12, 1), (4, 13, 4), (8, 12, 2), (10, 10, 6), (16, 9, 2), (18, 10, 2)],
    a,
    b,
    lvl=0.62,
    inst="f",
    pan=-0.2,
)
for j, m in enumerate([50, 57, 62, 66, 69, 74, 78, 81]):
    put(mus, veena(m, 3, 1), a + j * 0.05, 0.4, (j - 3.5) * 0.12)
groove(a + 4 * B, b, 0.62, False, False)
# 6 the first minute, then the plant: drums thin to let it breathe
M1 = [
    (0, 5, 1),
    (1, 7, 1),
    (2, 8, 2),
    (4, 7, 1),
    (5, 8, 1),
    (6, 10, 2),
    (8, 9, 1),
    (9, 8, 1),
    (10, 7, 2),
    (12, 5, 1),
    (13, 7, 1),
    (14, 8, 2),
]
M2 = [
    (0, 10, 2),
    (2, 9, 1),
    (3, 8, 1),
    (4, 9, 2),
    (6, 8, 1),
    (7, 7, 1),
    (8, 8, 2),
    (10, 7, 1),
    (11, 5, 1),
    (12, 7, 4),
]
section(["onb"], [D_, Bm], [M1], 0.92, True)
a, b = st["tul"], st["pho"]
chords(a, b, [G_, D_, A_], 1.35, 1900)
line(
    [
        (0, 8, 3),
        (3, 9, 1),
        (4, 10, 4),
        (8, 9, 2),
        (10, 8, 2),
        (12, 10, 2),
        (14, 12, 2),
        (16, 13, 3),
        (19, 12, 1),
        (20, 10, 4),
    ],
    a,
    b,
    lvl=0.66,
    inst="f",
    pan=-0.2,
)
line(
    [
        (1, 5, 1),
        (3, 7, 1),
        (6, 8, 1),
        (9, 5, 1),
        (11, 7, 1),
        (13, 7, 1),
        (14, 8, 1),
        (15, 9, 1),
        (16, 10, 1),
        (17, 9, 1),
        (18, 10, 1),
        (19, 12, 1),
        (20, 13, 1),
        (21, 12, 1),
        (22, 13, 2),
    ],
    a,
    b,
    lvl=0.5,
    pan=0.3,
)
groove(a + 6 * B, b, 0.55, False, False)
# 7 the features: one tune, a new colour for each
section(["pho"], [D_, Bm], [M1], 0.95)
section(["sto"], [Bm, G_, D_], [M2, M1], 0.86, False, False, 1200)
line(
    [(4, 5, 4), (10, 7, 3), (14, 8, 4), (18, 7, 4), (22, 8, 4), (26, 9, 4), (30, 10, 5)],
    st["sto"],
    st["que"],
    lvl=0.42,
    inst="f",
    pan=-0.25,
)
section(
    ["que"],
    [G_, D_, A_],
    [
        [
            (0, 5, 1),
            (1, 5, 1),
            (2, 8, 1),
            (3, 7, 1),
            (4, 10, 1),
            (5, 8, 1),
            (6, 9, 2),
            (8, 8, 1),
            (9, 7, 1),
            (10, 8, 1),
            (11, 9, 1),
            (12, 10, 2),
            (14, 9, 1),
            (15, 8, 1),
        ],
        M1,
    ],
    1.0,
)
section(
    ["cal"],
    [D_, G_],
    [
        [
            (0, 10, 1),
            (1, 10, 1),
            (2, 12, 2),
            (4, 13, 2),
            (6, 12, 1),
            (7, 10, 1),
            (8, 12, 2),
            (10, 13, 2),
        ]
    ],
    1.08,
    cut=2000,
)
section(
    ["wra"],
    [Bm, A_],
    [[(0, 13, 2), (2, 12, 1), (3, 10, 1), (4, 9, 2), (6, 8, 2), (8, 9, 1), (9, 10, 1), (10, 9, 2)]],
    1.0,
)
# 8 Thatha: everything stops. A drone, a flute, then a heartbeat that becomes the drum
a, b, c, d, e = st["e1"], st["e2"], st["e3"], st["e4"], st["e5"]
put(mus, tanpura(e - a - 0.6, 0.62), a, 0.5)
put(mus, strings([38, 50, 57], b - a + 0.5, 1, 700, 1, 0.8), a, 1.3)
line(
    [(0, 5, 2), (2.4, 7, 1.2), (4, 8, 3), (7.4, 7, 2.4)],
    a + 0.15,
    b + 0.3,
    lvl=0.66,
    inst="f",
    pan=-0.15,
)
chords(b, c, [Bm, G_, D_], 1.0, 1100)
line([(0, 7, 2), (2, 8, 3)], b, c, lvl=0.5, inst="f", pan=-0.2)
line(
    [(12, 5, 2), (14, 7, 2), (16, 8, 2), (18, 9, 2), (20, 10, 2), (22, 9, 1), (23, 8, 3)],
    b,
    c,
    lvl=0.62,
)
i = 0
while b + i * B < c - 0.1:
    put(drm, thom(0.8, 62), b + i * B, 0.42)
    put(drm, thom(0.45, 58), b + i * B + B * 0.3, 0.34)
    i += 2
chords(c, d, [G_, D_], 1.2, 1500)
groove(c, d, 0.55, False, False)
line(
    [
        (0, 8, 1),
        (1, 9, 1),
        (2, 10, 2),
        (4, 9, 1),
        (5, 8, 1),
        (6, 7, 2),
        (8, 8, 1),
        (9, 9, 1),
        (10, 10, 2),
        (12, 12, 2),
    ],
    c,
    d,
    lvl=0.6,
)
chords(d, e, [Bm, G_, A_], 1.25, 1700)
groove(d, V("th") - 0.2, 0.7, False, False)
line([(0, 9, 1), (1, 10, 1), (2, 12, 3), (5, 10, 1), (6, 9, 2)], d, V("th"), lvl=0.6)
line([(9.6, 5, 3), (12.6, 7, 2), (14.6, 8, 3.4)], d, e, lvl=0.55, inst="f", pan=-0.2)
# home: the theme again, with everyone in it
a, b = e, st["r1"]
put(drm, taiko(0.9), V("th2") - 0.1, 0.7)
chords(a, b, [D_, G_, D_], 1.5, 2400)
line([(0, 5, 1), (1, 7, 1), (2, 8, 1), (3, 9, 1)], a, b, lvl=0.6)
x = a + round((V("th2") - a) / B) * B
line(TH, x, b, lvl=0.72)
line(
    [(0, 10, 4), (4, 12, 3), (7, 13, 1), (8, 12, 2), (10, 10, 5)],
    x,
    b,
    lvl=0.62,
    inst="f",
    pan=-0.2,
)
groove(x + 2 * B, b, 0.75, False, False)
a, b = st["r1"], st["end"]
put(drm, taiko(), a, 0.8)
chords(a, b, [G_, A_], 1.45, 2600, 3)
groove(a, b, 1.12)
line(
    [
        (0, 10, 1),
        (1, 12, 1),
        (2, 13, 1),
        (3, 12, 1),
        (4, 13, 1),
        (5, 14, 1),
        (6, 15, 2),
        (8, 14, 1),
        (9, 13, 1),
        (10, 14, 2),
    ],
    a,
    b,
    lvl=0.78,
)
line([(0, 13, 4), (4, 15, 4), (8, 14, 4)], a, b, lvl=0.5, inst="f", pan=-0.25)
a = st["end"]
put(drm, taiko(), a, 1.1)
put(mus, strings([38, 50, 57, 62, 66, 69, 74], DUR - a + 0.4, 1, 2300, 0.25, 1.6), a, 1.9)
line(
    [(0, 10, 3), (3, 12, 1), (4, 13, 2), (6, 12, 1), (7, 10, 6)],
    a,
    DUR,
    lvl=0.55,
    inst="f",
    pan=-0.2,
)
for j, m in enumerate([38, 50, 57, 62, 66, 69, 74]):
    put(mus, veena(m, 3.4, 1), a + 6 * B / 2 + j * 0.045, 0.5, (j - 3) * 0.13)


# --- sound effects ---
def whoosh(d=0.5, v=1, lo=300, hi=5200):
    t = tt(d)
    n = rng.normal(size=len(t))
    out = np.zeros_like(t)
    K = 14
    for i in range(K):
        c = lo * (hi / lo) ** (i / (K - 1))
        w = np.exp(-(((t / d - (i + 0.5) / K * 0.8) * 7) ** 2))
        out += flt(n, "band", [c * 0.75, min(c * 1.35, 20000)]) * w
    return out * np.sin(np.pi * t / d) ** 1.2 * v


def boom(v=1):
    t = tt(1.1)
    return (
        np.sin(2 * np.pi * (44 * t + 60 * (1 - np.exp(-t * 18)) / 18 * 1.4)) * np.exp(-t * 4)
        + flt(rng.normal(size=len(t)), "low", 900) * np.exp(-t * 22) * 0.5
    ) * v


def pop(v=1):
    t = tt(0.1)
    return np.sin(2 * np.pi * (420 * t + 2600 * t * t * 2)) * np.exp(-t * 38) * v


def chime(v=1):
    out = np.zeros(int(1.6 * R))
    for j, m in enumerate([74, 78, 81, 86, 90]):
        t = tt(1.1)
        x = sum(
            np.sin(2 * np.pi * hz(m) * r * t) * np.exp(-t * z) * a
            for r, z, a in ((1, 4, 1), (2.76, 9, 0.4), (5.4, 16, 0.2))
        )
        i = int(j * 0.055 * R)
        out[i : i + len(x)] += x
    return out * 0.35 * v


def ringer(v=1):  # an old button phone
    out = np.zeros(int(0.46 * R))
    mel = [88, 83, 86, 91, 88, 83]
    for j, m in enumerate(mel):
        t = tt(0.075)
        x = np.sign(np.sin(2 * np.pi * hz(m) * t)) * 0.5 + np.sin(2 * np.pi * hz(m) * t)
        i = int(j * 0.075 * R)
        out[i : i + len(x)] += x * np.minimum(1, (0.075 - t) * 200)
    return flt(flt(out, "band", [700, 4200]), "low", 4200) * 0.55 * v


def click(v=1):
    t = tt(0.05)
    return flt(rng.normal(size=len(t)), "band", [1200, 7000]) * np.exp(-t * 160) * v


def noise(d, lo, hi):
    return flt(rng.normal(size=int(d * R)), "band", [lo, hi])


def fade(x, a, b):
    n = len(x)
    t = np.arange(n) / R
    return x * np.clip(t / a, 0, 1) * np.clip((n / R - t) / b, 0, 1)


def rain(d):
    x = noise(d, 900, 9000) * 0.10 + noise(d, 200, 900) * 0.08
    k = np.zeros(len(x))
    i = rng.integers(0, len(x) - 2000, int(d * 70))
    k[i] = rng.random(len(i))
    return fade(
        x
        + fftconvolve(k, np.sin(2 * np.pi * 3100 * tt(0.012)) * np.exp(-tt(0.012) * 380))[: len(x)]
        * 0.5,
        0.4,
        1.2,
    )


def crick(d):
    t = tt(d)
    o = 0
    for f, r, p in ((4300, 1.35, 0), (3850, 1.02, 0.4), (4700, 0.83, 0.7)):
        o = (
            o
            + np.sin(2 * np.pi * f * t)
            * (np.sin(2 * np.pi * 23 * t + p) > 0)
            * (((t * r + p) % 1) < 0.42)
            * 0.33
        )
    return fade(flt(o, "band", [3000, 6500]) * 0.22 + noise(d, 120, 500) * 0.10, 0.6, 0.9)


def heart():
    x = np.zeros(int(1.0 * R))
    y = thom(1, 48)
    x[: len(y)] += y
    i = int(0.24 * R)
    x[i : i + len(y)] += y[: len(x) - i] * 0.7
    return x


def rustle(d=1.0):
    t = tt(d)
    k = np.zeros(len(t))
    i = (rng.beta(3, 3, 260) * len(t)).astype(int).clip(0, len(t) - 1)
    k[i] += rng.random(260)
    g = noise(0.03, 2500, 9000) * np.exp(-tt(0.03) * 120)
    return fftconvolve(k, g)[: len(t)] * 1.1 + whoosh(d, 0.7, 500, 6000)[: len(t)]


def bird():
    o = np.zeros(int(1.6 * R))
    for s0, f in ((0, 3300), (0.14, 3700), (0.3, 3500), (0.85, 4100), (0.98, 3800)):
        t = tt(0.11)
        x = np.sin(2 * np.pi * (f * t + 2600 * t * t)) * np.sin(np.pi * t / 0.11) ** 2
        i = int(s0 * R)
        o[i : i + len(x)] += x
    return o * 0.3


def bellt():
    t = tt(3.2)
    return (
        sum(
            np.sin(2 * np.pi * 620 * r * t + p) * np.exp(-t * z) * a
            for r, z, a, p in (
                (1, 1.2, 1, 0),
                (2.01, 1.9, 0.55, 1),
                (2.98, 2.6, 0.35, 2),
                (4.17, 4, 0.2, 0.5),
                (5.43, 6, 0.12, 1),
            )
        )
        * 0.32
    )


def shine():
    o = np.zeros(int(1.9 * R))
    for j in range(14):
        t = tt(0.7)
        x = np.sin(2 * np.pi * hz(86 + [0, 2, 4, 7, 9][j % 5] + 12 * (j // 7)) * t) * np.exp(-t * 7)
        i = int((j * 0.055) * R)
        o[i : i + len(x)] += x * 0.16
    return o


def dive():
    t = tt(1.0)
    return (
        whoosh(1.0, 1.1, 120, 4200)[: len(t)]
        + 0.6 * np.sin(2 * np.pi * (150 * t - 55 * t * t)) * np.sin(np.pi * t) ** 2
    )


def tap2(f=900, v=1):
    t = tt(0.08)
    return (
        np.sin(2 * np.pi * f * t) * np.exp(-t * 60)
        + 0.5 * np.sin(2 * np.pi * f * 2.4 * t) * np.exp(-t * 90)
    ) * v


def ringback():
    t = tt(0.42)
    return (
        (np.sin(2 * np.pi * 400 * t) + np.sin(2 * np.pi * 450 * t))
        * 0.25
        * np.clip(t / 0.02, 0, 1)
        * np.clip((0.42 - t) / 0.03, 0, 1)
    )


def radio(d=1.2):
    t = tt(d)
    return fade(
        noise(d, 900, 3600) * (0.5 + 0.5 * np.sin(2 * np.pi * 7 * t)) * 0.25
        + np.sin(2 * np.pi * (600 * t + 500 * np.sin(2 * np.pi * 1.3 * t) / 8)) * 0.05,
        0.05,
        0.5,
    )


for k, t, v in EV:
    p = rng.uniform(-0.35, 0.35)
    if k == "riser":
        x = whoosh(2.0, 1, 160, 7500) * np.linspace(0, 1, int(2.0 * R)) ** 1.6
        put(fx, x, t, 0.85)
    elif k == "tick":
        put(fx, tap2(700 + 900 * v, 1), t + 0.1, 0.3 * v, p)
        put(fx, whoosh(0.3, 0.5, 500, 3500), t, 0.35 * v, -p)
    elif k == "land":
        put(fx, boom(), t, 0.95 * v)
        put(drm, taiko(), t, 0.8 * v)
    elif k in ("iris", "ring") and v == 1 and k == "iris":
        put(fx, whoosh(0.95, 1, 220, 4800), t - 0.5, 0.85)
        put(fx, shine(), t - 0.3, 0.5)
        put(fx, boom(), t, 0.4)
    elif k == "leaves":
        put(fx, rustle(1.15), t - 0.55, 1.1, -0.2)
        put(fx, whoosh(1.0, 1, 250, 3600), t - 0.55, 0.6, 0.2)
    elif k == "aperture":
        [put(fx, click(), t - 0.24 + j * 0.035, 0.7, -0.3 + j * 0.1) for j in range(5)]
        put(fx, whoosh(0.5, 1, 400, 3000), t - 0.3, 0.5)
        put(fx, click(), t, 1.3)
    elif k == "barswipe":
        [
            put(
                fx,
                tap2(330 * 2 ** (MO[j % 5] / 12 + j // 5), 0.8),
                t - 0.36 + j * 0.045,
                0.3,
                (j % 4 - 1.5) * 0.3,
            )
            for j in range(12)
        ]
        put(fx, whoosh(0.7, 1, 300, 5000), t - 0.35, 0.5)
    elif k == "flip":
        put(fx, whoosh(0.36, 1, 500, 5200), t - 0.34, 0.9, -0.4)
        put(fx, whoosh(0.36, 1, 700, 6500), t, 0.9, 0.4)
        put(fx, click(), t, 0.8)
        put(fx, boom(), t + 0.02, 0.4)
    elif k == "tiles":
        [
            put(fx, tha(0.8, 520 + j * 45), t - 0.33 + j * 0.055, 0.42, (j % 4 - 1.5) * 0.35)
            for j in range(10)
        ]
        put(fx, boom(), t, 0.4)
    elif k == "whip":
        put(fx, whoosh(0.44, 1.2, 350, 6500), t - 0.24, 1.15)
        put(fx, boom(), t + 0.03, 0.45)
    elif k == "dive":
        put(fx, dive(), t - 0.62, 1.0)
        put(fx, boom(), t + 0.02, 0.6)
    elif k == "dip":
        put(fx, boom(), t - 0.1, 0.5)
    elif k == "glow":
        x = whoosh(1.1, 1, 300, 6500) * np.linspace(0, 1, int(1.1 * R)) ** 1.8
        put(fx, x, t - 1.05, 1.1)
    elif k in ("whoosh", "glide"):
        put(
            fx,
            whoosh(0.55 if k == "whoosh" else 1.5, 1, 200, 4200),
            t - (0.2 if k == "whoosh" else 0),
            0.8 * v,
        )
    elif k == "kick":
        put(fx, thom(1, 105), t, 0.9)
        put(fx, click(), t, 0.8)
        [put(fx, thom(0.7, 120), t + q, 0.6) for q in (0.38, 0.72)]
    elif k == "kick1":
        put(fx, thom(1.1, 95), t + 0.35, 1.0)
        put(fx, click(), t + 0.35, 0.9)
    elif k == "city":
        put(amb, rain(v), t, 0.62)
        put(amb, fade(noise(v, 60, 240), 0.5, 1.4), t, 0.30)
    elif k == "crickets":
        put(amb, crick(v), t, 0.55)
    elif k == "heart":
        put(fx, heart(), t, 0.55)
        put(fx, heart(), t + 1.0, 0.4)
    elif k == "leafup":
        put(fx, shine(), t, 0.5)
        put(fx, rustle(0.7), t, 0.35)
    elif k == "hit":
        put(fx, boom(), t, 1.0 * v)
    elif k == "shine":
        put(fx, shine(), t, 0.8)
    elif k == "pops":
        [put(fx, pop(), t + j * 0.08, 0.34, (j % 3 - 1) * 0.4) for j in range(6)]
    elif k == "pop":
        put(fx, pop(), t, 0.42 * v, p)
    elif k == "tool":
        put(fx, tap2(1180, 1), t + 0.02, 0.3 * v, -0.3)
        put(fx, tap2(1760, 1), t + 0.1, 0.3 * v, -0.3)
        put(fx, whoosh(0.22, 0.6, 900, 6000), t - 0.05, 0.5 * v, -0.4)
    elif k == "name":
        put(fx, shine(), t - 0.05, 0.42)
        put(fx, tap2(620, 1), t, 0.3)
        put(mus, veena(74, 1.8, 0.9), t, 0.3, -0.2)
        put(mus, veena(81, 1.8, 0.8), t + 0.09, 0.24, 0.2)
    elif k == "bell":
        put(fx, bellt(), t, 0.42)
    elif k == "birds":
        put(amb, bird(), t, 0.24 * v, -0.5)
        put(amb, bird(), t + 1.7, 0.17 * v, 0.6)
    elif k in ("growlong", "grow"):
        put(fx, chime(), t, 0.4 * v, -0.2)
        if k == "growlong":
            [
                put(fx, tap2(hz(sc(MO, j + 5)), 1), t + 0.15 + j * 0.12, 0.2, (j % 5 - 2) * 0.2)
                for j in range(12)
            ]
    elif k == "tap":
        put(fx, click(), t, 0.5 * v)
        put(fx, pop(), t, 0.18 * v)
    elif k == "shutter":
        put(fx, click(), t, 1.2)
        put(fx, click(), t + 0.075, 1.0)
    elif k == "radio":
        put(fx, radio(), t, 0.7, -0.4)
    elif k == "card":
        put(fx, whoosh(0.2, 1, 900, 7000), t - 0.06, 0.55 * v, p)
        put(fx, click(), t + 0.06, 0.35)
    elif k == "tock":
        put(fx, tha(1, 900), t, 0.4)
        put(fx, boom(), t, 0.25)
    elif k == "ding":
        put(fx, chime(0.8), t, 0.6, 0.3)
    elif k == "ring" and v < 1:
        put(fx, ringback(), t, 0.45)
    elif k == "ring":
        put(fx, whoosh(0.9, 1, 250, 3800), t - 0.45, 0.7)
        put(fx, bellt(), t, 0.12)
    elif k == "join":
        [
            put(fx, tap2(q, 1), t + j * 0.11, 0.35, (j - 1.5) * 0.3)
            for j, q in enumerate((660, 880, 990, 1320))
        ]
    elif k == "phone":
        put(fx, ringer(), t, 0.55 * v, 0.4)
    elif k == "click":
        put(fx, click(), t, 0.9, 0.4)
    elif k.startswith("strum"):
        [
            put(mus, veena(m, 2.4, 0.8), t + j * 0.032, 0.36, (j - 2) * 0.15)
            for j, m in enumerate([50, 57, 62, 66, 69] if k != "strum2" else [50, 57, 62, 64, 69])
        ]
t0 = st["team"]
d = 2.35
t = tt(d)
n = sum(flt(rng.normal(size=len(t)), "band", [f, f * 1.7]) for f in (420, 700, 1100))
put(amb, n * np.sin(np.pi * t / d) ** 0.7 * (1 + 0.4 * np.sin(2 * np.pi * 3 * t)), t0, 0.12)


def room(d, k, lo=5200):
    t = tt(d)
    h = np.stack([flt(rng.normal(size=len(t)), "low", lo) * np.exp(-t * k) for _ in (0, 1)], 1)
    return h / np.sqrt((h**2).sum(0))


def wet(b, h, a):
    return b + a * np.stack([fftconvolve(b[:, c], h[:, c])[: len(b)] for c in (0, 1)], 1)


hall = room(2.8, 2.1)
mus = wet(mus, hall, 0.46)
drm = wet(drm, room(1.4, 4.5), 0.2)
fx = wet(fx, room(1.8, 3.4), 0.26)


def rd(p):
    w = wave.open(p)
    return np.frombuffer(w.readframes(w.getnframes()), np.int16) / 32768


for k, (a, _) in TT["v"].items():
    x = rd(str(OUT / "voices" / f"{k}.wav"))
    x = flt(x, "high", 85)
    x = x / np.sqrt((x[abs(x) > 0.02] ** 2).mean()) * 0.13
    if k == "k1":
        x = flt(x, "band", [300, 3700]) * 1.25
    if k in ("th", "th2"):
        x = flt(x, "band", [170, 5400]) * 1.15
    if k not in ("k1", "th", "th2"):
        x = x + 0.16 * flt(x, "high", 3500)
    x = (
        np.tanh(x * 2.2)
        / 2.0
        * {
            "p2": 0.9,
            "p3": 0.8,
            "e1": 0.86,
            "e6": 1.08,
            "r1": 1.08,
            "end": 1.05,
            "s1": 1.06,
            "k1": 0.95,
            "th2": 0.95,
        }.get(k, 1)
    )
    f = int(0.006 * R)
    x[:f] *= np.linspace(0, 1, f)
    x[-f:] *= np.linspace(1, 0, f)
    put(vo, x, a, 1.0, 0.25 if k in ("th", "th2") else 0.15 if k == "k1" else 0)
vo = wet(vo, room(0.6, 11), 0.08)
env = np.zeros(len(vo))
for a, b in TT["v"].values():
    env[int(max(0, a - 0.08) * R) : int((b + 0.05) * R)] = 1
raw = env.copy()
env = sosfiltfilt(butter(1, 2.6, fs=R, output="sos"), env).clip(0, 1)


def lev(x):
    return np.sqrt((x[:N] ** 2).mean())


def pk(x):
    return np.sqrt(
        np.percentile(
            fftconvolve((x[:N] ** 2).mean(1), np.ones(R // 2) / (R // 2), "same")[::2400], 90
        )
    )


tg = np.ones(len(mus))
for a, b, g in (
    (st["p"], V("p2"), 0.62),
    (V("p2"), st["sol"] - 0.5, 0.5),
    (st["sol"] - 0.3, st["onb"], 1.42),
    (st["tul"], st["pho"], 1.12),
    (st["cal"], st["wra"], 1.12),
    (st["e1"], st["e2"], 0.55),
    (st["e2"], st["e3"], 0.68),
    (st["e4"], st["e5"], 0.95),
    (st["e5"], V("e6"), 1.0),
    (V("e6") - 0.1, st["r1"], 1.25),
    (st["r1"], st["end"], 1.22),
    (st["end"], 99, 1.45),
):
    tg[int(a * R) : int(min(b, DUR + 4) * R)] = g
tg = sosfiltfilt(butter(1, 2, fs=R, output="sos"), tg)
music = (mus * (0.105 / pk(mus)) + drm * (0.062 / pk(drm))) * tg[:, None]
music -= (
    0.42 * np.stack([flt(music[:, c], "band", [900, 3200], 1) for c in (0, 1)], 1) * env[:, None]
)
bed = music * (1 - 0.62 * env)[:, None] + (fx * 0.26 + amb * 0.17) * (1 - 0.5 * env)[:, None]
mix = bed + vo * 1.2


def z(x, q):
    return np.sqrt((flt(x[q].mean(1), "band", [300, 4000]) ** 2).mean())


print("voice over bed 300-4000 Hz, dB:")
for k, (a, b) in TT["v"].items():
    q = slice(int(a * R), int(b * R))
    print(f"{k}:{20 * np.log10(z(vo * 1.2, q) / z(bed, q)):.0f}", end=" ")
print()
mix = mix[:N]
q = int(0.7 * R)
mix[-q:] *= np.linspace(1, 0, q)[:, None] ** 1.4
mix = np.tanh(mix * 1.0)
mix /= abs(mix).max() / 0.94
print(
    "rms by scene:",
    " ".join(f"{k}:{20 * np.log10(lev(mix[int(st[k] * R) : int(nx(k) * R)])):.0f}" for k in ks),
)
w = wave.open(str(OUT / "score.wav"), "wb")
w.setnchannels(2)
w.setsampwidth(2)
w.setframerate(R)
w.writeframes((mix * 32767).astype(np.int16).tobytes())
w.close()

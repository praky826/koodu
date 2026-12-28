"""Lay the voice lines on the beat and write page/times.js, which the picture and the score read.

Change `BEATS` to give a scene more or less room. Every cut lands on a beat of a 102 BPM pulse.
"""

import json
import pathlib
import wave

HERE = pathlib.Path(__file__).parent
OUT = HERE.parents[1] / "data" / "film"
BEAT = 60 / 102

# Scene: how many beats it lasts, then its lines as (seconds to wait first, line id).
SCENES = {
    "lang": (4, []),
    "tag": (6, [(0.15, "tag")]),
    "team": (4, [(0.28, "team")]),
    "p": (19, [(0.7, "p1"), (0.3, "p2"), (0.45, "p3")]),
    "sol": (10, [(0.3, "s1"), (0.12, "s2")]),
    "onb": (8, [(0.15, "o1")]),
    "tul": (12, [(0.3, "t1"), (0.4, "t2")]),
    "pho": (8, [(0.3, "f1")]),
    "sto": (17, [(0.25, "f2")]),
    "que": (12, [(0.25, "f3")]),
    "cal": (7, [(0.35, "f4")]),
    "wra": (11, [(0.3, "f5")]),
    "e1": (5, [(0.5, "e1")]),
    "e2": (13, [(0.25, "e2"), (0.12, "e2b"), (1.4, "k1")]),
    "e3": (7, [(0.2, "e3")]),
    "e4": (9, [(0.2, "e4"), (0.35, "th")]),
    "e5": (9, [(0.3, "e5"), (0.65, "th2"), (0.2, "e6")]),
    "r1": (6, [(0.3, "r1")]),
    "end": (7, [(0.45, "end")]),
}


def seconds(line: str) -> float:
    with wave.open(str(OUT / "voices" / f"{line}.wav")) as w:
        return w.getnframes() / w.getframerate()


def main() -> None:
    starts, voices, beats = {}, {}, 0
    for scene, (length, lines) in SCENES.items():
        starts[scene] = round(beats * BEAT, 4)
        t = starts[scene]
        beats += length
        for gap, line in lines:
            t += gap
            end = t + seconds(line)
            voices[line] = [round(t, 3), round(end, 3)]
            t = end
        spare = beats * BEAT - t
        print(
            f"{scene}: {spare:+.2f}s spare" + ("  <- the voice runs over" if spare < -0.1 else "")
        )
    times = {
        "st": starts,
        "v": voices,
        "beat": BEAT,
        "dur": round(beats * BEAT, 4),
        "total_beats": beats,
    }
    (HERE / "page" / "times.js").write_text("const TT=" + json.dumps(times))
    print(f"{beats} beats, {times['dur']}s")


if __name__ == "__main__":
    main()

# The pitch film

The 1 min 42 s Koodu film, as code. The picture is one web page that can draw any moment of the
film; the music and effects are computed; the narration is Sarvam Bulbul, already recorded here.

## Build it

You need the builders' three photos, which are **not in this repository and must not be added**.
Put them, cut out on a transparent background, at:

    data/film/team/rohit.png
    data/film/team/prakyath.png
    data/film/team/saswat.png

`data/` is ignored by git, and so are the finished films, because they show those faces.
You also need `ffmpeg`, `uv`, Node and Playwright's Chromium (see Install in `CLAUDE.md`). Then:

```bash
FPS=10 ./tools/film/build.sh
```

makes a quick draft, and without `FPS=10` it makes the real thing at 60 frames a second. Both write
`data/film/koodu-pitch.mp4` and a smaller `koodu-pitch-share.mp4`. Building makes no paid calls.

To look at single moments (in seconds) without filming, after one build:

```bash
NODE_PATH=web/node_modules node tools/film/render.cjs stills 45.6 76.4
```

## Change it

| To change | Edit |
|---|---|
| What is on screen | `page/film.js`, one block for each scene |
| How long a scene lasts, when a line starts | `SCENES` in `timing.py` |
| Music and sound effects | `score.py` |
| The app's colours, phone frame, tool labels, transitions | `page/lib.js` |
| The drawn family | `page/faces.js` |
| Words spoken | `lines.json`, then `voice.py` (spends Sarvam credits, asks for `--yes`) |

`page/times.js` is written by `timing.py`. Do not edit it.

## Good to know

- `assets/screens` are pictures of the app on branch `burning-laude-token-cuz-why-not` at `ad56d82`,
  with its sample family. That version calls Echoes "Stories" in its menu.
- "Koodu" and "Thatha" are written in Tamil script inside the English lines so that Bulbul says them
  as Tamil words.
- Thatha's call is labelled "Simulated call, sample family". Keep that until it has run on a real
  phone line.

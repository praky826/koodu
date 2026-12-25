# Koodu

> Water the plant. Keep your people close.

Koodu gives each family or friend group one shared tulsi plant that grows when its people
share a moment, do a small task or call together. Built for the Sarvam Year-End Hackathon,
"Call Family More". See [SPEC.md](SPEC.md) for what it does and [CONTRACTS.md](CONTRACTS.md)
for how the parts fit.

**Status:** the foundation is built (sign-up, groups, invite links, live updates). Photos, the
plant, calls, stories and the grandparent call are being built on top of it; the Sarvam
models below are planned uses and are faked until then. Nothing needs a key.

## Run it

You need [uv](https://docs.astral.sh/uv/), Node 24 and, on Windows, Git Bash.

```sh
uv sync && npm --prefix web ci && (cd web && npx playwright install chromium)
./dev.sh        # then open http://localhost:8000
```

`dev.sh` opens one port. It rebuilds the web app when `web/` or `content/` changes (refresh
the page) and restarts the server when `server/` changes.

To open it on a phone on the same network, use your computer's address:

```sh
KOODU_HOST=0.0.0.0 KOODU_ORIGIN=http://192.168.x.y:8000 ./dev.sh
```

The address must match exactly. Phones allow the camera, microphone and push only over
HTTPS, so those need a hosted copy.

## Which Sarvam products are used

| Product | Job |
|---|---|
| Sarvam 105B (`sarvam-105b-conversations`) | Screen text, weekly wrapped titles, the news script |
| Saaras (`saaras:v4`) | Spoken answers and stories |
| Bulbul (`bulbul:v4-flash`) | The puppet, story questions, wrapped narration |
| Mayura and Sarvam Translate | "See translation" and screen text for more languages |
| Prism (`sarvam-prism`) | Safety checks on what is read to a grandparent |
| Gemma 4 31B (Token Factory) | A sentence about an uncaptioned photo, for the news call |
| Voice Agents | The grandparent's phone call |

## Settings

Set them in the shell or in `.env` (see [.env.example](.env.example); never commit `.env`).

| Variable | Default | Meaning |
|---|---|---|
| `KOODU_ORIGIN` | `http://localhost:$KOODU_PORT` | The address people use |
| `KOODU_PORT`, `KOODU_HOST` | 8000, 127.0.0.1 | Where the server listens |
| `KOODU_DATA` | `./data` | Database, photos, audio and generated keys |
| `KOODU_SECRET` | made on first run | Required when the origin is HTTPS |
| `KOODU_TEST` | 0 | 1 adds test routes; refused unless the origin is localhost |
| `SARVAM_MODE`, `VOICE_MODE`, `CALL_MODE` | `fake` | Real services, when their keys are set |

Exactly one server process may use a data folder; a second one refuses to start.

## Docker

```sh
docker build -t koodu .
docker run -p 8000:8000 -v koodu-data:/data koodu
```

When hosted, also set `KOODU_ORIGIN` (HTTPS) and `KOODU_SECRET`.

## Check it

```sh
./check.sh foundation      # one task's checks; names are in TASKS.md
```

With the app started as `KOODU_TEST=1 ./dev.sh`, the clock can be moved:

```sh
curl -X POST http://localhost:8000/api/test/clock -H "Origin: http://localhost:8000" \
     -H "Content-Type: application/json" -d '{"now": "2027-01-02T16:00:00+05:30"}'
```

## Licence

[MIT](LICENSE)

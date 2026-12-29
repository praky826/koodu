# Koodu

> A shared courtyard that grows with your family.

Koodu helps families and friends keep in touch. Each group gets a courtyard with one shared
plant that grows when its people share a moment, do a small task or call each other. A
grandparent without a smartphone is included through an ordinary phone call. Built for the
Sarvam Year-End Hackathon, track "Call Family More".

## What it does

- **Courtyards** for family and friends, joined by invite link, each with a plant that grows
  day by day. Nobody is ever shown who did or did not take part.
- **Scenes, Peeks and Echoes:** short moments, photos that open once, and stories kept for
  later, with replies, a group chat and a timeline by month.
- **Group calls** (sound) and one-to-one video calls, through LiveKit. A group call is
  recorded only for those who say yes; the words are written down, the sound is not kept.
- **The grandparent's news call:** the family's photos and moments are told to a grandparent
  in their own language by phone or in the app. Their reply reaches the family only after
  they agree to send it.
- **Ask Koodu:** typed, spoken or photo questions, answered from what the family has told,
  and a private family tree.
- **Languages:** English and ten Indian languages on screen (machine translations, not yet
  checked by native speakers). "See translation" and "Listen" on what people share.

See [SPEC.md](SPEC.md), [CONTRACTS.md](CONTRACTS.md) and [ROHIT.md](ROHIT.md) for details.
Where they differ from the code, the code is right.

**Status:** a hackathon build. The main features have been tried by hand only in part, and
some automated browser tests are still out of date or failing.

## See it without installing anything

Open `koodu-interactive-flow-demo.html` in a browser (double-click it) and press Start: two people use Koodu by themselves for about four minutes. Then try it yourself. It is a walkthrough of the idea with made-up people: one file, no server, no npm, no internet. **It is not the app.** It has its own sample data, calls nothing, and nothing in `web/` or `server/` uses it.

The app itself is what the rest of this page is about.

## Run it

You need [uv](https://docs.astral.sh/uv/), Node 24 and, on Windows, Git Bash.

```sh
uv sync && npm --prefix web ci && (cd web && npx playwright install chromium)
./dev.sh        # then open http://localhost:8000
```

It runs without any key: AI answers are then samples, and the screen says so. For the real
services, `cp .env.example .env`, then set `SARVAM_MODE=live` with `SARVAM_API_KEY`, and as
needed `CALL_MODE=livekit` with `LIVEKIT_URL`, `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET`.
`VOICE_MODE=phone` also needs the `SARVAM_AGENT_*` values and `ELDER_DIAL_ALLOWLIST` (the only
numbers that are ever rung). Real services cost credits. Never commit `.env`.

`dev.sh` opens one port. It rebuilds the web app when `web/` or `content/` changes (refresh
the page) and restarts the server when `server/` changes.

To open it on a phone on the same network, use your computer's address:

```sh
KOODU_HOST=0.0.0.0 KOODU_ORIGIN=http://192.168.x.y:8000 ./dev.sh
```

The address must match exactly. Phones allow the camera, microphone and push only over
HTTPS, so those need a hosted copy.

## Which Sarvam products are used

| Product | Model | Job |
|---|---|---|
| Sarvam 105B | `sarvam-105b-conversations` | Quests, story questions, titles, summaries, wrap captions, the grandparent's news script, call summaries |
| Saaras | `saaras:v4` | Spoken answers, spoken questions, words in a recorded group call |
| Dictate | | Longer voice recordings written down as text |
| Bulbul | `bulbul:v4-flash` | Reading aloud: questions, stories, answers |
| Sarvam Translate | | "See translation" and screen text in more languages |
| Prism | `sarvam-prism` | Checks: nothing invented in summaries, news and answers; safe to read aloud |
| Gemma on Token Factory | `gemma4` | What a photo is of; answering Ask Koodu |
| EmbeddingGemma on Token Factory | `embeddinggemma-2` | Finding echoes by meaning |
| Voice Agents | | The grandparent's real phone call |

The AI code is in `server/koodu/ai/`; the voice agent setup is in
[content/elder-agent.md](content/elder-agent.md). Keys stay on the server, never in the
browser, and spending is capped in `server/koodu/ai/spend.py`.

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

## Hosting

One container, one process, one volume at `/data`, HTTPS in front. To try the container:

```sh
docker build -t koodu .
docker run -p 8000:8000 -v koodu-data:/data koodu
```

Open it at exactly `http://localhost:8000`. For any other address or port, add
`-e KOODU_ORIGIN=http://localhost:PORT`, or signing up is refused.

Run exactly one copy: a second one on the same volume refuses to start.

### On one server with Docker and Caddy

You need an always-on Linux server with a public address (2 CPUs and 2 GB of memory are a
sensible start), ports 80 and 443 open, and a host name whose DNS A record points at it.

1. Install Docker Engine with the Compose plugin: <https://docs.docker.com/engine/install/>.
2. Get the code: `git clone https://github.com/praky826/koodu && cd koodu`
3. `cp deploy/example.env deploy/.env`, then fill in `KOODU_DOMAIN` and `KOODU_SECRET`
   (`openssl rand -base64 32`). Keep a copy of the secret somewhere safe.
4. `docker compose -f deploy/compose.yaml up -d --build`
5. Check: `curl https://YOUR-DOMAIN/api/health` answers `{"ok":true,...}`. Caddy gets the
   certificate on first start; if it cannot, `docker compose -f deploy/compose.yaml logs caddy`
   says why.
6. Add the daily backup to root's crontab (`sudo crontab -e`):

   ```cron
   17 3 * * * docker exec koodu bash /app/tools/backup.sh >> /var/log/koodu-backup.log 2>&1
   ```

To update: `git pull`, then step 4 again. Running jobs finish before the old server stops.

Another host works too if it runs this `Dockerfile` as **one** instance with a lasting disk
at `/data`, serves it over HTTPS without buffering `/api/stream`, and sets `KOODU_ORIGIN`
(the exact public `https://` address) and `KOODU_SECRET`. No such host has been tried.

### Backups

`tools/backup.sh` writes `/data/backups/koodu-YYYY-MM-DD.db` (UTC date). It is safe while
the server runs. Three days are kept, so what people delete is gone from the backups within
three days. Old copies are removed only when the script runs, so look at its log now and then.

- The copies sit on the same disk as the database. They undo mistakes, not a lost disk. If
  you copy them elsewhere, or your host takes disk snapshots, delete those after 3 days too.
- What people chose to keep (`/data/kept`: the sound of echoes, scenes, old photos, faces) is
  copied to `/data/backups/kept`, and a deleted file leaves it within three days too.
- Photos that open once (`/data/photos`) and their voice are not backed up, on purpose: they are
  short-lived and should not outlive their deletion. After a restore, one that was removed since
  the backup will not load.
- If you did not set `VAPID_PRIVATE_KEY`, also save the file `/data/vapid` once. Without it,
  existing push subscriptions stop working.

To restore (this also brings back anything, accounts included, deleted since that day):

```sh
docker compose -f deploy/compose.yaml stop koodu
docker run --rm -v koodu-data:/data --entrypoint sh koodu -c \
  'cd /data && cp backups/koodu-YYYY-MM-DD.db koodu.db && rm -f koodu.db-wal koodu.db-shm
   mkdir -p kept && cp -n backups/kept/* kept/'
docker compose -f deploy/compose.yaml start koodu
```

### Load check

R28 is 100 people at once, reads under 500 ms at p95 and no 5xx. `tools/load.py` signs up its
own people and leaves them behind, so **never point it at the real app**. Run it against a
throwaway container, with `--url` equal to that container's `KOODU_ORIGIN`:

```sh
docker run -d --rm --name koodu-load -p 8000:8000 koodu
uv run python tools/load.py --url http://localhost:8000 --people 100 --seconds 180
docker stop koodu-load
```

## Check it

```sh
./check.sh foundation      # one task's checks; names are in TASKS.md
```

With the app started as `KOODU_TEST=1 ./dev.sh`, the clock can be moved:

```sh
curl -X POST http://localhost:8000/api/test/clock -H "Origin: http://localhost:8000" \
     -H "Content-Type: application/json" -d '{"now": "2027-01-02T16:00:00+05:30"}'
```

## Team

Built by The Inverted Full Stack:

- Rohit ([@royeet1](https://github.com/royeet1))
- [@praky826](https://github.com/praky826)
- [@trsaswat06](https://github.com/trsaswat06)

## Licence

[MIT](LICENSE)

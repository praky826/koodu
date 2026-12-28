# Koodu

> Call home more often.

**For your people, and for the one who is not in the group chat.** Built for the Sarvam
Year-End Hackathon, track "Call Family More".

![Home with a grandparent who asked for a call, the call sheet, the courtyard and its plant, the grandparent's keypad phone, and family stories](docs/screens.webp)

| | |
|---|---|
| Live app | *Not hosted yet* |
| Video | *Not recorded yet; the script is in [docs/DEMO.md](docs/DEMO.md)* |
| Try it here | `./dev.sh`, open <http://localhost:8000>, tap **Try the demo**. No keys needed |

## The idea

Every family has someone who is not in the group chat: a keypad phone, another language, no
wish to learn an app. They hear the news last, and they wait to be called.

1. **Koodu rings them.** Every two days, if there is news, on their ordinary phone and in
   their language. It says it is a computer, tells what the family shared, and asks if they
   would like to say something back, or would like a call, and when.
   Their message comes to you in their own voice, if they said yes to that.
2. **You see who asked.** "Thatha would like a call. After seven in the evening." One tap
   rings them, with two things to tell them.
3. **Talking grows the family's plant.** A date on which you talked grows it two days. A photo,
   a story or a small task done by two of you grows it one. It never goes back, and nobody is
   ever told who called and who did not.

Around that: one-to-one and group calls, photos that stay, stories kept in the teller's own
voice, one small quest a day, and "See translation" and "Listen" on what people write.

They can also ask back: "Who sent that photo?", "What else did she share?", "Ask Ananya to call
me." Koodu answers only from what the family shared with everyone, and says so when it does not
know. [How it works](docs/FAMILY.md).

## What is real and what is a sample

Without keys everything runs, and whatever is a sample says so on the screen.

| Part | Without keys | With keys |
|---|---|---|
| The grandparent's call | Played on screen, step by step, nobody is rung | `VOICE_MODE=models` speaks in the browser; `phone` rings a phone. **`phone` has never been tried on a real line** |
| Calls between people | Connect, but carry no sound | LiveKit carries sound and picture. **Not tried with real keys** |
| Words, translation, titles, news | Samples written by hand | Sarvam. Ran on 28 December 2026 |
| Ringing a grandparent yourself | Opens your phone's own dialler | The same |

The app is written in English and has drafts in ten Indian languages: Hindi, Kannada, Tamil,
Telugu, Malayalam, Bengali, Marathi, Gujarati, Punjabi and Odia. Sarvam 105B wrote most of the
lines and read them again with a word list. **No native speaker has read them yet.** The other
twelve languages show the app in English.

**One real call, measured.** On 28 December 2026 a whole grandparent call in Tamil ran on
Bulbul, Saaras and Prism in the browser, with a computer voice playing the grandparent: news of
a photo, a message, a yes to sending it, a wish to be called and a time. It cost
₹1.21; one in Hindi cost ₹1.01. Koodu answered in 2 to 3 seconds after most answers and in about
5 when it read the message back. All live work that day, translation included, cost ₹34.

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
| Sarvam 105B (`sarvam-105b-conversations`) | Screen text in ten languages, quests, titles, the news script |
| Saaras (`saaras:v4`) | The grandparent's answers, with the family's names as hints |
| Dictate | Spoken stories, with the family's names as vocabulary |
| Bulbul (`bulbul:v4-flash`) | The grandparent's call, "Listen", wrapped narration |
| Sarvam Translate | "See translation" and screen text for more languages |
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

## Hosting

One container, one process, one volume at `/data`, HTTPS in front. To try the container:

```sh
docker build -t koodu .
docker run -p 8000:8000 -v koodu-data:/data koodu
```

Open it at exactly `http://localhost:8000`. For any other address or port, add
`-e KOODU_ORIGIN=http://localhost:PORT`, or signing up is refused.

Run exactly one copy: a second one on the same volume refuses to start.

### On Railway, without a server of your own

Railway builds this `Dockerfile` and gives an `https://….up.railway.app` address. Its trial is
5 dollars for 30 days and asks for no card. We ran the image as Railway does (its variables, a
disk owned by root, 1 GB of memory); **it has not been tried on Railway itself**.

1. The repository must be yours, or its owner does this. Otherwise fork it on GitHub and untick
   "Copy the `main` branch only".
2. On <https://railway.com>, sign in with GitHub and make a project from that repository. In the
   service's settings, under the source, choose the branch.
3. In **Variables**, open the raw editor and paste this, with a secret of your own
   (`openssl rand -base64 32`; keep a copy):

   ```
   KOODU_SECRET=
   PORT=8000
   RAILWAY_RUN_UID=0
   ```

   The last line is needed: Railway's disk belongs to root, and Koodu cannot write there without it.
4. Add a **volume** to the service, mounted at `/data`. Without it, every deploy loses everything.
5. In the settings, under networking, generate a domain, with port 8000.
6. Deploy again, so that Koodu learns its address. Then open `/api/health` on it.

Keep it at one replica, with sleeping off. Set `KOODU_ORIGIN` only for a domain of your own.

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
(the exact public `https://` address) and `KOODU_SECRET`.

### Before you share the link

- Open `/api/health`: `ai`, `voice` and `calls` say which parts are real.
- Sign up on a phone over HTTPS, allow the microphone, record a story and play it back.
- On an iPhone, notifications need Add to Home Screen first.
- Real Sarvam stops at the caps in `server/koodu/ai/spend.py`: 3 rupees for each demo visitor
  and 100 in all. After that the demo goes on with samples.

### Backups

`tools/backup.sh` writes `/data/backups/koodu-YYYY-MM-DD.db` (UTC date). It is safe while
the server runs. Three days are kept, so what people delete is gone from the backups within
three days. Old copies are removed only when the script runs, so look at its log now and then.

- The copies sit on the same disk as the database. They undo mistakes, not a lost disk. If
  you copy them elsewhere, or your host takes disk snapshots, delete those after 3 days too.
- Photos (`/data/photos`) and audio are not backed up, on purpose: they are short-lived and
  should not outlive their deletion. After a restore, a photo removed since the backup will
  not load.
- If you did not set `VAPID_PRIVATE_KEY`, also save the file `/data/vapid` once. Without it,
  existing push subscriptions stop working.

To restore (this also brings back anything, accounts included, deleted since that day):

```sh
docker compose -f deploy/compose.yaml stop koodu
docker run --rm -v koodu-data:/data --entrypoint sh koodu -c \
  'cd /data && cp backups/koodu-YYYY-MM-DD.db koodu.db && rm -f koodu.db-wal koodu.db-shm'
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

## Licence

[MIT](LICENSE)

## More

- [ROHIT.md](ROHIT.md): how it works inside, the rules every feature follows, known gaps.
- [docs/PRODUCT.md](docs/PRODUCT.md): map, journeys and test results.
- `koodu-interactive-flow-demo.html`: a walkthrough of an **earlier** version, in one file that
  opens without a server. It is not the app, and some of what it shows is gone.

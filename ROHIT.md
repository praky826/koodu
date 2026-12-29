# Rohit's version of Koodu

"Call home more often." This branch, `rohitmessingaroundwithai`, started from `burning-laude-token-cuz-why-not`, which started from `sarvam-ready`. `main` and `ui` are untouched.

## What was there, and what changed

| Kept from praky | Changed here | New here |
| --- | --- | --- |
| Accounts, invites, 23 languages, calls, grandparent call (simulated), snaps, voice notes, demo, budget guard | Dark forest look on every screen, from small phones to desktops; four tabs; the plant never goes back; wraps retold, inside Memories | Six plants, eight kinds of group, collective growth, one daily quest, photos with replies, family memories, topics to talk about, the journal "Around the courtyard", "See translation" and "Listen" everywhere |

## Two separate things

- **The app** is `web/` and `server/`. Run it with `./dev.sh`.
- **The walkthrough** is one file, `koodu-interactive-flow-demo.html`. On a laptop it opens inside a phone, with a button for full width. Double-click it: no install, no server, no internet. **Start** plays a four-minute story by itself, with two people on two phones (one phone at a time on a small screen); it can be paused, sped up and skipped by part. **Try it yourself** opens every part, and **Step by step** is the guided tour of 21 screens. The people are made up, and it shares no code path, data or route with the app. It shows an **earlier** version, with parts that are gone. It is made from `tools/flow-demo/` (`build.py`), and `node tools/flow-demo/check.cjs 390x844` clicks through all of it.

## How the app is laid out

On a laptop the app opens inside a phone frame (`web/src/Desk.tsx`), with a button for the full-width layout.

Four tabs: Home, Photos, Stories, You. The code, addresses and data keep older names: moments are Photos, memories are Stories. Weekly wraps are inside Stories.

**Home puts calling first.** A grandparent who asked for a call is the card at the top, with when and in their own words; under it, "Who shall we ring?" with everyone's face; then the courtyards. The code is in `web/src/features/calls/`: `RingElder.tsx` is the sheet for a grandparent and `RingOne.tsx` for a relative where the server has no LiveKit: two photos to talk about, or else a question (`Tell.tsx`), then their phone (`Dial.tsx`). Only after ringing does it ask "Did you get to talk?" (`Talked.tsx`); "We talked another way" is a quiet line for visits and other calls. `Who.tsx` has the card, the faces and, before anybody is here, "Who would you like to talk to more?". Numbers for your own dialler are kept only on your phone (`kept.ts`) and go when you sign out.

A courtyard has its name and switcher, its plant in a yard with a kolam of 30 loops, one lit for each day it grew (`ui/plant/kolam.tsx`), four boxes (call first), the grandparent's card, one card for today, then the latest three of Around the courtyard. People, the grandparent and settings are behind the button at the top right.

**Taken out of the app on this branch**, so that calling is what is left: Throwback Detective, This week's question, and photos that open once (Peeks and the 4 pm camera that opened by itself). Their server routes, tables and tests stay, so nobody's data is lost, but no screen leads there. The Sunday notification that was the weekly question now asks who you would like to ring.

"Around the courtyard" (`/g/:id/journal`) is one list of what was shared: photos, stories, activities and milestones, with replies under what they answer. It reads the same records as Photos and Stories, so nothing is stored twice. Stories is the library to keep; the journal is what has been happening. Maps, journeys and test results are in `docs/PRODUCT.md`.

**The first minutes** (28 December, after two reviewers argued over the whole app). Sign-up asks only a name; a courtyard takes two steps; the three-card tour is one card, "Who would you like to talk to more?", with a grandparent first. What people enjoy is asked in the chat. "Call the group" with nobody else there opens the grandparent's sheet or the invite, not an endless ring.

**What a grandparent means.** In a `models` call each answer goes to Prism once (`ai.understand`): yes, no, who is this, louder, again, stop, a message, a time, a question about the family, and whether they are unwell or want a call. The word lists in `transcript.py` stay as the backup. A refusal always wins, and "yes, tell Meena to call" is a yes to the call, not to sending the message. When someone is unwell the family gets the ordinary "would like a call", with no reason. On the keypad 2 is always no.

**A grandparent can ask.** In a `models` call: "Who sent that photo?", "What else did she share?", "Ask Ananya to call me". Answers come only from what the whole courtyard shared, or Koodu says it does not know. Only Ananya sees "They asked for you by name." Under each photo, and in the news, there is a question worth asking them. All of it is in `docs/FAMILY.md`.

**A grandparent's own voice.** In a call that Koodu holds itself (`VOICE_MODE=models`), the message is read back with "I will send them this in your own voice". Only after a yes is that one clip kept (`elder_voice`), playable by the courtyard's members, and it goes when the grandparent is removed. Everything else they say is dropped. The voice agent (`web`, `phone`) keeps no clip.

**Someone new comes in.** An invite link shows the courtyard and who is asking in WhatsApp and similar apps (`server/koodu/web.py`), and the others get one notice, "Priya is here", with a way to ring them. A dead link says only "Koodu".

## The six plants

Tulsi, Golden Pothos, Spider Plant, Prayer Plant, Peperomia, Hibiscus. `server/koodu/species.py` lists them and which kind of group each is suggested for. The person who made a courtyard may change its plant at any time; growth, milestones and privacy do not change.

The pictures are our own 3D renders in `web/public/plants`. `manifest.json` lists exactly what exists. To make them again: `tools/plants/render.py` in Blender's Python, then again with `--masks --out MASKS`, then `tools/plants/finish.py --layers MASKS`. That last step takes each picture apart into leaves (`plant/`) and pot (`pot/`), so that the leaves move under a finger and the pot stays still.

## How a plant grows

Every plant is a seed on day 1 and fully grown on day 30, with a picture of its own for each day (`day-01` to `day-30`; `bloom-day-…` in a week together). The rule is in `server/koodu/tulsi.py`:

- **A date on which people talked: two days** (`TALKED`). A group call or a call between two people of 30 seconds or more, a grandparent's message, or "We talked" after ringing an ordinary phone (a grandparent's or a relative's).
- **A date on which two different people did anything: one day** (`SHARED`, `PEOPLE`). Someone alone in a courtyard grows it by themself.
- **Any other date: nothing.** It never goes back.
- More on the same date adds no more.

A call between two people grows every courtyard they share. "We talked" is a person's word and is not checked; the server does not store who said it. A full plant stays for 10 more such dates, then a new pot starts.

`server/koodu/growth.py` scores each day. The score does not change how fast the plant grows; who came by decides when it flowers. It holds every number, in `Rule`.

- **People, 6 of 10.** How many different people came by today, against a fair target: half the group, at least 2, at most 6.
- **Variety, 2 of 10.** Up to three different kinds of thing: photos, memories, quests, talking, games, the grandparent.
- **Together, 2 of 10.** Someone did something with someone else.

Doing the same thing again adds nothing. The plant has its best week, in its own way, when 60% of the group came by on at least 3 days. Scores are never shown, and who took part is never shown and is deleted within two weeks.

## How a plant looks after a date without

`server/koodu/vitality.py`. Every day from 2 to 30 has its own dry pictures.

| Quiet dates in a row | Looks | Picture |
| --- | --- | --- |
| 0 or 1 | fresh | `day-…` |
| 2 to 4 | drooping | `quiet-day-…` |
| 5 or more | very dry | `long-day-…` |

It is fresh again on the next date that counts, and it is as big as it was. It sends no notification.

## Which Sarvam model does what

| Job | Model | Without a key |
| --- | --- | --- |
| Voice to words | Dictate, with the names of the people in your courtyards as vocabulary; Saaras in the grandparent's call | a sample sentence |
| Quests, story questions, titles, summaries, wrap captions | sarvam-105b-conversations | samples in `content/samples.en.json`, or the person's own words |
| Pick the best quest, check a summary invents nothing, judge a guess | Sarvam Prism | a plain rule |
| Translation | Sarvam Translate | a sample |
| Reading aloud | Bulbul | the browser's own voice |
| What an uncaptioned photo shows, for the grandparent's news | Gemma on Token Factory | nothing is said |

All of it is in `server/koodu/ai/`. Nothing in the browser knows a key. Every answer carries where it came from, and anything that is a sample says so on screen.

## Switching the real AI on

Put `SARVAM_MODE=live` and `SARVAM_API_KEY=...` in `.env` (never in chat, code or git) and restart. `ai/spend.py` stops spending at its caps.

## Privacy rules every feature follows

- A moment goes only to the courtyards its sender tapped. None is chosen for them except the one they were in.
- A memory is private unless its author says otherwise. Private and selected memories never reach the timeline, the wrap, the plant or a count.
- Nobody sees who opened, skipped, answered or did something. The one exception is a person's own choice: after a quest they may tap "Tell the courtyard you did it". The journal shows a call without saying who joined.
- Something a person may not see answers 404.
- Deleting a memory, moment or account also deletes sound, transcript, summary and files.

## What is going on now, for "Something to talk about"

The team writes it in `content/this-week.en.json`: a match, a festival, some news, each with the days it shows and the interests it is for. It comes before the general topics, needs no restart, and leaves by itself after its last day. News carries a source and a link. `tests/acceptance/rohit/test_this_week.py` checks the file.

## For someone adding a feature

- Tables are in `schema.py`. Files that people keep go through `media.py`, so that deleting an account finds them.
- Tell the plant with `tulsi.add(conn, group, user, kind, together=...)` and the day's quest with `quests.did(...)`.
- Text a person can translate or hear: `words.register(kind, reader)` on the server, `<Words>` on screen.
- Sample pictures are our own renders and drawings: `tools/photos/render.py`, `tools/people/draw.js`.
- Sample data for the demo: `features/<name>/sample.py` with `seed(conn, demo)`.

## Left for later

A real telephone line for the grandparent's call, LiveKit keys, live news and match topics, video, twelve more languages.

## Known gaps

- The main features and a whole grandparent call ran against the real Sarvam on 28 December (no phone line, no voice agent). Koodu answers in 2 to 3 seconds, and in about 5 when it reads a message back. Nothing has run on a real phone.
- The names given to Dictate changed nothing in the one test made, with a clear computer voice. Whether they help with real, older voices is not known.
- Ten languages cover the screens and the demo's words. **No native speaker has read any of it.** `tools/i18n_build.py --keep-existing` fills in what is missing and leaves alone what a person wrote. The other twelve languages would go through Sarvam Translate, at about ₹54 each.
- There is more on screen than the old wording limits allow (2 tests in `tests/content/test_wording.py` fail for this, as they did before this branch).
- The browser tests in `web/e2e` were written for older screens: most fail, here and before the new layout alike (13 pass). They need rewriting.
- `node tools/journeys/run.cjs` does the acceptance tasks by itself, on the new screens. It is not a test with people.
- A story longer than 30 seconds is written down by a Dictate job (up to 3 minutes).

## The look (29 December)
Every screen was scored by five reviewers against Shneiderman's eight golden rules and Nielsen's heuristics, then rebuilt to rules they all voted for.

- One main button on a screen, in green. Orange is for calling somebody and nothing else. Lilac marks what is new.
- Type comes only from the names in `web/src/theme.css` (`--t-display` to `--t-cap`): no sizes in components. "Text size" on the You page scales all of them.
- Shared parts are in `web/src/ui/screen.tsx` and `styles.css`. Use `Wait` while loading or when it failed, `Sheet` for a panel, `Foot` for the main button, `YardBand` for the plant.
- Nothing to press is smaller than 48px, and no words are cut.
- Every reason to come back is a person, never a count: no streaks, no "you missed", no guilt.
- `node tools/journeys/frames.cjs OUT [address] [language] [width]` photographs all 56 screens and lists what is too small, cut or too wide. `SIZE=2` is the largest text. Run it after changing a screen.

## Words on screen
- Less explaining, more showing: a heading of 2 to 5 words, one short line only if it is needed, buttons of 2 to 4 words.
- Explanations go behind a tap (`.more` in `web/src/styles.css`). Privacy, consent and quest steps stay in view.
- Never shorten what people wrote. A changed English line changes in Hindi, Kannada and Tamil too, or it says so.
- The grandparent's news is photos and moments only. Tasks, group calls and plant growth are left out (changes R19).
- The call says who it is when asked, takes "later" and "stop" for what they mean, and asks before it stops for good (`elder/talk.py`).
- The demo's grandparent call can be played again and again. A real grandparent never hears the same news twice.
- Sound is served in parts (`server/koodu/ranges.py`), because Safari does not play it otherwise.
- The grandparent's script looks at every photo and sums up alike ones, in place of reading the first six.
- `VOICE_MODE=models`: the grandparent call uses Bulbul, Saaras and Prism turn by turn, with no voice agent. `web` and `phone` still use the agent.

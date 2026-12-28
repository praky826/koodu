# Rohit's version of Koodu

"A shared courtyard that grows with your family." One branch, `rohits-version`, started from praky's `ui` branch. `main` is untouched.

## What was there, and what changed

| Kept from praky | Changed here | New here |
| --- | --- | --- |
| Accounts, invites, 23 languages, calls, grandparent call (simulated), snaps, voice notes, demo, budget guard | Dark forest look on every screen, from small phones to desktops; four tabs; the plant never shrinks or dies; wraps retold, inside Memories | Six plants, eight kinds of group, collective growth, one daily quest, moments with replies, family memories, topics to talk about, the journal "Around the courtyard", "See translation" and "Listen" everywhere |

## Two separate things

- **The app** is `web/` and `server/`. Run it with `./dev.sh`.
- **The walkthrough** is one file, `koodu-interactive-flow-demo.html`. On a laptop it opens inside a phone, with a button for full width. Double-click it: no install, no server, no internet. **Start** plays a four-minute story by itself, with two people on two phones (one phone at a time on a small screen); it can be paused, sped up and skipped by part. **Try it yourself** opens every part, and **Step by step** is the guided tour of 21 screens. The people are made up, and it shares no code path, data or route with the app. It is made from `tools/flow-demo/` (`build.py`), and `node tools/flow-demo/check.cjs 390x844` clicks through all of it.

## How the app is laid out

On a laptop the app opens inside a phone frame (`web/src/Desk.tsx`), with a button for the full-width layout.

Four tabs: Home, Scenes, Echoes, You. On screen, moments are called Scenes, memories Echoes, snaps Peeks, and the shared story question This week's question; the code, addresses and data keep the old names. Weekly wraps are inside Echoes. The Hindi, Kannada and Tamil names carry the meaning and still need someone who speaks each language to check them. A courtyard has its name and switcher, its plant, the stage, today's quest (one main button), something to talk about, four shortcuts (one opens Around the courtyard), then people and settings.

"Around the courtyard" (`/g/:id/journal`) is one list of what was shared: scenes, echoes, activities and milestones, with replies under what they answer. It reads the same records as Scenes and Echoes, so nothing is stored twice. Echoes is the library to keep; the journal is what has been happening. Maps, journeys and test results are in `docs/PRODUCT.md`.

## The six plants

Tulsi, Golden Pothos, Spider Plant, Prayer Plant, Peperomia, Hibiscus. `server/koodu/species.py` lists them and which kind of group each is suggested for. The person who made a courtyard may change its plant at any time; growth, milestones and privacy do not change.

The pictures are our own 3D renders in `web/public/plants`. `manifest.json` lists exactly what exists. All six stand in the same pot, with the koodu logo on it (`tools/plants/logo.png`, from the logo animation). To make them again: `tools/plants/render.py` in Blender's Python, then `tools/plants/finish.py`. Each picture is taken as leaves (`plant/`) and pot (`pot/`), so that the leaves move under a finger and the pot stays still. On a courtyard's own screen the garden behind the plant is in the light of the hour on the device (`web/src/ui/plant/garden.tsx`, pictures from `finish.py --backdrops`); `?time=18:00` in the address shows any hour. No other screen changes.

## How a plant grows

Every plant is a seed on day 1 and fully grown on day 30, with a picture of its own for each day (`day-01` to `day-30`; `bloom-day-…` in a week together). It grows with the tasks and the calendar:

- On a date when every member did a task (a quest or something from the list), it grows one day. Only one, however many tasks are done.
- On a date when someone did none, it goes back one day, never below the seed, and its leaves dry. This is settled when the date is over, in the time zone of the group.
- Someone who joins is not waited for on their first date.
- Photos and calls do not make it older. They decide when it flowers.

A full plant stays for 10 more such dates, then a new pot starts. The app shows the date of each day it grew. It never says who has or has not done a task. The rule is in `server/koodu/tulsi.py`; set `EVERYONE = False` there and one person's task is enough for the date. How far each plant is on each day is in `DAYS` in `tools/plants/grow.py`.

`server/koodu/growth.py` scores each day. The score does not change how fast the plant grows; who came by decides only when it flowers. It holds every number, in `Rule`.

- **People, 6 of 10.** How many different people came by today, against a fair target: half the group, at least 2, at most 6.
- **Variety, 2 of 10.** Up to three different kinds of thing: photos, memories, quests, talking, the grandparent.
- **Together, 2 of 10.** Someone did something with someone else.

Doing the same thing again adds nothing. The plant has its best week, in its own way, when 60% of the group came by on at least 3 days. Scores are never shown, and who took part is never shown and is deleted within two weeks.

## How a plant looks after a date without

`server/koodu/vitality.py`. Every day from 2 to 30 has its own dry pictures.

| Dates in a row without everyone's task | Looks | Picture |
| --- | --- | --- |
| 0 | fresh | `day-…` |
| 1 | dry | `quiet-day-…` |
| 2 or more | very dry | `long-day-…` |

It is fresh again as soon as everyone has done a task. What opened with the plant, such as deeper story questions, stays open. It sends no notification.

## Which Sarvam model does what

| Job | Model | Without a key |
| --- | --- | --- |
| Voice to words | Dictate | a sample sentence |
| Quests, story questions, titles, summaries, wrap captions | sarvam-105b-conversations | samples in `content/samples.en.json`, or the person's own words |
| Pick the best quest, check a summary invents nothing, judge a guess | Sarvam Prism | a plain rule |
| Translation | Sarvam Translate | a sample |
| Reading aloud | Bulbul | the browser's own voice |
| Photo clues | Gemma on Token Factory | sample clues |

All of it is in `server/koodu/ai/`. Nothing in the browser knows a key. Every answer carries where it came from, and anything that is a sample says so on screen.

## Switching the real AI on

Put `SARVAM_MODE=live` and `SARVAM_API_KEY=...` in `.env` (never in chat, code or git) and restart. `ai/spend.py` stops spending at its caps.

## Privacy rules every feature follows

- A moment goes only to the courtyards its sender tapped. None is chosen for them except the one they were in.
- A memory is private unless its author says otherwise. Private and selected memories never reach the timeline, the wrap, the plant or a count.
- Nobody sees who opened, skipped, answered or did something. The one exception is a person's own choice: after a quest they may tap "Tell the courtyard you did it". The journal mentions a call without saying who joined.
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

Real telephone calls, closeness settings on screen, live news and match topics, video, the rest of the translations.

## Known gaps

- Nothing here has run against the real Sarvam yet, nor on a real phone.
- Hindi and Kannada cover 1,371 of 1,761 lines and Tamil 481: the main screens. The rest shows in English (2 tests in `test_setup_languages.py` fail for this). No native speaker has read any of it.
- There is more on screen than the old wording limits allow (4 tests in `tests/content/test_wording.py` fail for this).
- The browser tests in `web/e2e` were written for the old screens and have not been updated or run.
- `node tools/journeys/run.cjs` does the 15 acceptance tasks by itself. It is not a test with people.
- "Let my photos come back" covers snaps, not moments. A memory longer than 30 seconds is written down by a Dictate job (up to 3 minutes).

## Words on screen
- Less explaining, more showing: a heading of 2 to 5 words, one short line only if it is needed, buttons of 2 to 4 words.
- Explanations go behind a tap (`.more` in `web/src/styles.css`). Privacy, consent and quest steps stay in view.
- Never shorten what people wrote. A changed English line changes in Hindi, Kannada and Tamil too, or it says so.
- The grandparent's news is photos and moments only. Tasks, group calls and plant growth are left out (changes R19).
- The grandparent's script looks at every photo and sums up alike ones, in place of reading the first six.
- `VOICE_MODE=models`: the grandparent call uses Bulbul, Saaras and Prism turn by turn, with no voice agent. `web` and `phone` still use the agent.

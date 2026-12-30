# Rohit's version of Koodu

"A shared courtyard that grows with your family." One branch, `rohits-version`, started from praky's `ui` branch. `main` is untouched.

## What was there, and what changed

| Kept from praky | Changed here | New here |
| --- | --- | --- |
| Accounts, invites, 23 languages (the language page offers English and ten), calls, grandparent call (simulated), snaps, voice notes, demo, budget guard | Dark forest look on every screen, from small phones to desktops; four tabs; the plant never shrinks or dies; wraps retold, inside Memories | Six plants, eight kinds of group, collective growth, one daily quest, moments with replies, family memories, topics to talk about, Throwback Detective, the journal "Around the courtyard", "See translation" and "Listen" everywhere |

## Two separate things

- **The app** is `web/` and `server/`. Run it with `./dev.sh`.
- **The walkthrough** is one file, `koodu-interactive-flow-demo.html`. On a laptop it opens inside a phone, with a button for full width. Double-click it: no install, no server, no internet. **Start** plays a four-minute story by itself, with two people on two phones (one phone at a time on a small screen); it can be paused, sped up and skipped by part. **Try it yourself** opens every part, and **Step by step** is the guided tour of 21 screens. The people are made up, and it shares no code path, data or route with the app. It is made from `tools/flow-demo/` (`build.py`), and `node tools/flow-demo/check.cjs 390x844` clicks through all of it.

## How the app is laid out

On a laptop the app opens inside a phone frame (`web/src/Desk.tsx`), with a button for the full-width layout.

Four tabs: Home, Scenes, Echoes, You. On screen, moments are called Scenes, memories Echoes, snaps Peeks, and the shared story question This week's question; the code, addresses and data keep the old names. Weekly wraps and old photos are inside Echoes; Throwback Detective also has its own button in Scenes. The Hindi, Kannada and Tamil names carry the meaning and still need someone who speaks each language to check them. A courtyard has its name and switcher, its plant with a ring that shows its growth, four boxes (scene, echo, call, text chat), one card for today (waiting photos, otherwise the quest), then the latest three of Around the courtyard. People, the grandparent and settings are behind the button at the top right. Something to talk about is in the chat (`/g/:id/chat`).

"Around the courtyard" (`/g/:id/journal`) is one list of what was shared: scenes, echoes, activities and milestones, with replies under what they answer. It reads the same records as Scenes and Echoes, so nothing is stored twice. Echoes is the library to keep; the journal is what has been happening. Its **Timeline** tab (`?kind=timeline`, `courtyard/timeline.py`, `journal/Timeline.tsx`) keeps the scenes and echoes of all the years together, by month: a branch with a leaf for each month, larger when more was kept, and "Scenes" or "Echoes" alone. It took the place of the tabs Scenes and Echoes. Peeks, and echoes that are private or for chosen people, are not in it, not even for their author. Maps, journeys and test results are in `docs/PRODUCT.md`.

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
- **Variety, 2 of 10.** Up to three different kinds of thing: photos, memories, quests, talking, games, the grandparent.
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
| Ask Koodu: reading echoes for the family map, answering, looking at a photo, drafting a question | Gemma 4 | plain rules that quote the closest words |
| Ask Koodu: finding echoes by meaning | EmbeddingGemma 2 | words only |
| Ask Koodu: does the answer say only what the echoes say | Sarvam Prism | not used |
| Ask Koodu: a spoken question; an answer read aloud | Saaras; Bulbul | a sample question; the browser's own voice |

All of it is in `server/koodu/ai/`. Nothing in the browser knows a key. Every answer carries where it came from, and anything that is a sample says so on screen.

## Asking the echoes

`server/koodu/features/ask/` and `web/src/features/ask/`, opened from Echoes.

- **Family map** (`/map`). In a family courtyard it is a tree: grandparents, parents' generation, you and yours, children. Tap someone for their stories and what the echoes say. Other courtyards show faces and names only. Behind it, each echo is read once for the people, places, things, events and times in it, and every fact keeps the exact words it came from. "My father" belongs to whoever said it, and two names become one person only when someone says yes, or when the viewer has set the relation (for that viewer only).
- **Relations.** In a family courtyard each person can set who someone is to them, and what they call them. Only the one who set it sees it (`kin` and `called`), it can be changed or skipped, and Ask Koodu uses it. Other courtyards never ask. Every language has its own family words; a native reader has not checked them yet.
- **Ask** (`/ask`), by typing, by voice or about a photo. `agent.py` is a LangGraph loop: first it answers from the 24 closest echoes (12 were too few for a year of them; long echoes fill it sooner), which is enough for most questions and takes about half the time; if that finds nothing, only a part, or does not pass the check, it goes on: search, check whether that is enough, search again or follow a link on the map, answer. It stops when looking finds nothing new. "What happened in March?" takes another way: the plan names the days, the echoes told then are read, whatever their words, and each line of the answer is checked against its own echo. With each echo goes the day it was told and the days before it, so that "yesterday" in an echo has a date. The writer first lists what was only asked for, wanted or planned, so that it is not told as done. Prism then checks the answer against the echoes and against that list; a refused answer is written once more, and if that does not pass either, the screen says "I am not sure" and shows the echoes. With no answer, up to 3 echoes that speak of the same thing are offered as related, each with a checked line on what it tells; when none does, it says so and offers Ask the family. "How I found this" lists the steps.
- **Story keeper** (`keeper.py`). When nobody has told something, Koodu suggests who may know and drafts the question in that person's language. The asker changes it and sends it, or not. It waits on top of that person's Echoes, with a dot on the tab: "Tell it" or "Not this one". The echo they tell comes back to the asker if they may open it.

**May Koodu read them?** Nothing is read, and nothing from an echo is on the map or in an answer, before its teller says yes on a card in Echoes or Ask (`ask_agree`, `/api/reading`). It is changed on the privacy page. A no takes back the facts, the vectors and every answer made from their echoes (trigger `ask_taken_back`). Nobody else is told: an echo that Koodu may not read is simply not found, so the screen says "I did not find this" and not "nobody told it".

**Many people at once.** Sarvam counts calls a minute for the whole app. A call it refuses for that (429) is sent again after a wait (`WAITS` in `ai/client.py`), and reading new echoes waits while a question is being answered.

**What each person sees.** `Graph(conn, user, group)` loads only the echoes that person may open, and everything else is built on it, so a private echo cannot reach a map, a search, a prompt or an answer. When an echo changes, goes or is no longer shared, so do the answers made from it. Conversations are only for the person who asked. The sound of a question and the photo are not kept, and Koodu never says who is in a photo. An asker cannot tell a question that was set aside from one that waits, or from one answered with an echo that is not for them. There are no reminders.

**How well it does.** `eval/ask/RESULTS.md` has the numbers and what they do not show. `tools/ask_eval.py` measures again and says first what that costs. To change the instructions for reading echoes, also raise `ENGINE` in `ai/ask.py`: every echo is then read again. The money has a cap of its own, `ask`, in `ai/spend.py`.

## Switching the real AI on

Put `SARVAM_MODE=live` and `SARVAM_API_KEY=...` in `.env` (never in chat, code or git) and restart. `ai/spend.py` stops spending at its caps.

## Privacy rules every feature follows

- A moment goes only to the courtyards its sender tapped. None is chosen for them except the one they were in.
- A memory is private unless its author says otherwise. Private and selected memories never reach the timeline, the wrap, the plant or a count.
- Nobody sees who opened, skipped, answered or did something. The one exception is a person's own choice: after a quest they may tap "Tell the courtyard you did it". The journal names those who guessed an old photo right, never those who did not, and a call without saying who joined.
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

- The main features ran once against the real Sarvam on 28 December (no phone calls, no voice agent). Nothing has run on a real phone.
- Hindi and Kannada cover about 1,380 of 1,770 lines and Tamil about 500: the main screens. The rest shows in English (2 tests in `test_setup_languages.py` fail for this). No native speaker has read any of it.
- There is more on screen than the old wording limits allow (4 tests in `tests/content/test_wording.py` fail for this).
- The browser tests in `web/e2e` were written for older screens: most fail, here and before the new layout alike (13 pass). They need rewriting.
- `node tools/journeys/run.cjs` does the acceptance tasks by itself, on the new screens. It is not a test with people.
- "Let my photos come back" covers snaps, not moments. A memory longer than 30 seconds is written down by a Dictate job (up to 3 minutes).

## Closest with, in the wrap
- Each person's wrap has a page of their own: the member the echoes bring them together with most, and up to two more (`server/koodu/features/wrapped/closest.py`). It is worked out when shown, from the family map, and is never stored or told to anyone.
- An echo one of the two told about the other counts 3, one by someone else that names both counts 1. It takes at least 2 echoes; with fewer there is no page. All echoes up to the end of that week count, not only the week's.
- Only echoes told to the whole courtyard count, by tellers who let Koodu read theirs. Being named often is not the same as being close: it is a guess from what was told.

## Words on screen
- Less explaining, more showing: a heading of 2 to 5 words, one short line only if it is needed, buttons of 2 to 4 words.
- Explanations go behind a tap (`.more` in `web/src/styles.css`). Privacy, consent and quest steps stay in view.
- Never shorten what people wrote. A changed English line changes in Hindi, Kannada and Tamil too, or it says so.
- The grandparent's news is photos and moments only. Tasks, group calls and plant growth are left out (changes R19).
- The grandparent's script looks at every photo and sums up alike ones, in place of reading the first six. It says what each photo is of in a few words, then what was written with it, and never describes how the picture looks. Scenes are looked at too, unless `ELDER_SEES_SCENES=0`.
- A grandparent who has just been added is rung at once and asked for their yes (08:00 to 20:30, only where the button rings a real phone). After a yes the same call goes on to the news; with none it says so. If no call goes out, the page says why and the button stays.
- `VOICE_MODE=models`: the grandparent call uses Bulbul, Saaras and Prism turn by turn, with no voice agent. `web` and `phone` still use the agent.

## Recorded group calls
- A group call is sound only. One-to-one calls keep video. The plant counts group calls as before.
- Nothing is recorded until someone in the call says yes, and then only those who say yes. Each device records its own microphone. Everyone sees the sign, and anyone can stop it. A no is stored nowhere and told to nobody.
- Pieces become text at once (`ask.hear`); the sound is never written to disk. After the call `ask.talk` writes a summary, picks what may be worth keeping (each from one person's own words) and a question for next time. The rest of what each one said can be kept too.
- Nothing is an echo until its speaker keeps it. They choose who can open it: those recorded in the call (the starting choice) or the courtyard, and can change it later. Ask Koodu then searches it like any echo, by the same rules, and marks it "from a call".
- A yes taken back, leaving the courtyard or deleting the account takes the words, picks and summary with it (triggers in `schema.py`). What nobody kept goes after 7 days.
- Code: `server/koodu/features/calls/tape.py`, `web/src/features/calls/{tape.ts,Recording,After,Starters}`.

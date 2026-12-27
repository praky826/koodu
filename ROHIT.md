# Rohit's version of Koodu

"A shared courtyard that grows with your family." One branch, `rohits-version`, started from praky's `ui` branch. `main` is untouched.

## What was there, and what changed

| Kept from praky | Changed here | New here |
| --- | --- | --- |
| Accounts, invites, 23 languages, calls, grandparent call (simulated), snaps, voice notes, demo, budget guard | Dark forest look on every screen, from small phones to desktops; four tabs; the plant never dries or shrinks; wraps retold, inside Memories | Six plants, eight kinds of group, collective growth, one daily quest, moments with replies, family memories, topics to talk about, seven games, courtyard timeline, "See translation" and "Listen" everywhere |

## How the app is laid out

On a laptop the app opens inside a phone frame (`web/src/Desk.tsx`), with a button for the full-width layout.

Four tabs: Home, Moments, Memories, You. Weekly wraps and old photos are inside Memories. A courtyard has its name and switcher, its plant, the stage, today's quest (one main button), something to talk about, four shortcuts, what happened lately, then people and settings. Maps, journeys and test results are in `docs/PRODUCT.md`.

## The six plants

Tulsi, Golden Pothos, Spider Plant, Prayer Plant, Peperomia, Hibiscus. `server/koodu/species.py` lists them and which kind of group each is suggested for. The person who made a courtyard may change its plant at any time; growth, milestones and privacy do not change.

The pictures are our own 3D renders, 144 of them, in `web/public/plants`. `manifest.json` lists exactly what exists. To make them again: `tools/plants/render.py` in Blender's Python, then `tools/plants/finish.py`.

## How a plant grows

`server/koodu/growth.py` holds every number, in `Rule`.

- **People, 6 of 10.** How many different people came by today, against a fair target: half the group, at least 2, at most 6.
- **Variety, 2 of 10.** Up to three different kinds of thing: photos, memories, quests, talking, games, the grandparent.
- **Together, 2 of 10.** Someone did something with someone else.

Doing the same thing again adds nothing. A quiet week takes nothing away. The plant has its best week, in its own way, when 60% of the group came by on at least 3 days. Scores are never shown, and who took part is never shown and is deleted within two weeks.

## Which Sarvam model does what

| Job | Model | Without a key |
| --- | --- | --- |
| Voice to words | Dictate | a sample sentence |
| Quests, story questions, titles, summaries, wrap captions | sarvam-105b-conversations | samples in `content/samples.en.json`, or the person's own words |
| Pick the best quest, check a summary invents nothing, judge a guess | Sarvam Prism | a plain rule |
| Translation | Mayura, or Sarvam Translate for the languages Mayura lacks | a sample |
| Reading aloud | Bulbul | the browser's own voice |
| Photo clues | Gemma on Token Factory | sample clues |

All of it is in `server/koodu/ai/`. Nothing in the browser knows a key. Every answer carries where it came from, and anything that is a sample says so on screen.

## Switching the real AI on

Put `SARVAM_MODE=live` and `SARVAM_API_KEY=...` in `.env` (never in chat, code or git) and restart. `ai/spend.py` stops spending at its caps.

## Privacy rules every feature follows

- A moment goes only to the courtyards its sender tapped. None is chosen for them except the one they were in.
- A memory is private unless its author says otherwise. Private and selected memories never reach the timeline, the wrap, the plant or a count.
- Nobody sees who opened, skipped, answered or did something.
- Something a person may not see answers 404.
- Deleting a memory, moment or account also deletes sound, transcript, summary and files.

## For someone adding a feature

- Tables are in `schema.py`. Files that people keep go through `media.py`, so that deleting an account finds them.
- Tell the plant with `tulsi.add(conn, group, user, kind, together=...)` and the day's quest with `quests.did(...)`.
- Text a person can translate or hear: `words.register(kind, reader)` on the server, `<Words>` on screen.
- Sample data for the demo: `features/<name>/sample.py` with `seed(conn, demo)`.

## Left for later

Real telephone calls, closeness settings on screen, live news and match topics, video, the rest of the translations.

## Known gaps

- Nothing here has run against the real Sarvam yet, nor on a real phone.
- Hindi and Kannada cover 1,340 of 1,718 lines and Tamil 450: the main screens. The rest shows in English (2 tests in `test_setup_languages.py` fail for this). No native speaker has read any of it.
- There is more on screen than the old wording limits allow (4 tests in `tests/content/test_wording.py` fail for this).
- The browser tests in `web/e2e` were written for the old screens and have not been updated or run.
- `node tools/journeys/run.cjs` does the 15 acceptance tasks by itself. It is not a test with people.
- "Let my photos come back" covers snaps, not moments. A memory longer than 30 seconds keeps its sound but is not written down.

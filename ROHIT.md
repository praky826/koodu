# Rohit's version of Koodu

"A shared courtyard that grows with your family." One branch, `rohits-version`, started from praky's `ui` branch. `main` is untouched.

## What was there, and what changed

| Kept from praky | Changed here | New here |
| --- | --- | --- |
| Accounts, invites, 23 languages, calls, grandparent call (simulated), snaps, voice notes, demo, budget guard | Dark forest courtyard on every screen; five tabs; the plant never dries or shrinks; wraps retold | Collective growth, one daily quest, moments, family memories, Throwback Detective, courtyard timeline, "See translation" and "Listen" everywhere |

## How a courtyard is laid out

Name and switcher, the Tulsi, its stage, today's quest (one main button), two small ideas, recent moments and stories, then people. Tabs: Home, Memories, Moments, Wraps, Profile.

## How the Tulsi grows

`server/koodu/growth.py` holds every number, in `Rule`.

- **People, 6 of 10.** How many different people came by today, against a fair target: half the group, at least 2, at most 6.
- **Variety, 2 of 10.** Up to three different kinds of thing: photos, memories, quests, talking, games, the grandparent.
- **Together, 2 of 10.** Someone did something with someone else.

Doing the same thing again adds nothing. A quiet week takes nothing away. The plant flowers for the week when 60% of the group came by on at least 3 days. Scores are never shown, and who took part is never shown and is deleted within two weeks.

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

Real telephone calls, closeness settings on screen, more mini-games, video, translated screens for the new English words (they show in English until the catalogues are built).

## Known gaps

- Nothing here has run against the real Sarvam yet, nor on a real phone.
- New English words have no Hindi or Kannada yet, so those screens mix languages (2 tests in `test_setup_languages.py` fail for this).
- There is more on screen than the old wording limits allow (4 tests in `tests/content/test_wording.py` fail for this).
- The browser tests in `web/e2e` were written for the old screens and have not been updated or run.
- "Let my photos come back" covers snaps, not moments. A memory longer than 30 seconds keeps its sound but is not written down.

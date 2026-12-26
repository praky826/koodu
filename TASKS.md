# Tasks

## How phases run
A phase is one wave of the table below.

- Each task is built by a Sonnet builder agent, except T2, which a stronger model writes. Each phase is tested by Haiku tester agents.
- Phases 1, 2 and 7 are solo. Other phases run up to 3 builders at once, each in its own worktree.
- A tester tests only the current phase: it runs `./check.sh NAME` for that phase's tasks and follows the "Tester steps" on their cards. It does not run `./check.sh all` or test other phases.
- A tester reports pass or fail with the command output. It never edits code, tests or checks.
- On a fail, send the output back to the same Sonnet builder that wrote the code. That builder fixes it, then a Haiku tester tests again.
- Keep each builder alive until the tester passes its task. Never stop, close or replace it while its tests fail.
- After 3 failed rounds, keep the builder alive and ask the user how to proceed.
- The next phase starts only when every task in the current phase has passed and is merged, one branch at a time.
- Checks and acceptance tests are written by T1, T2 or a stronger model, never by a tester. A builder who thinks a test is wrong stops and says so.
- `./check.sh all` belongs to T15 only.
- Repo is public with commits every day (hackathon scoring). Never commit keys, phone numbers or real family photos.

## Running a parallel phase, step by step
For the orchestrating session. Start it with plain `claude` in the main checkout, on `main`, and keep that one session for the whole phase. Example: phase 3.

**1. Check the start.** `git status --short` prints nothing, and the previous phase's checks pass on `main`.

**2. Make one worktree per task.**
```bash
for T in T3 T4 T5; do
  git worktree add -b "$T" ".worktrees/$T" main
  (cd ".worktrees/$T" && uv sync --locked && npm --prefix web ci) || echo "SETUP FAILED $T"
done
```
Do not use `claude -w` or the Agent option `isolation: "worktree"`: once the repo has a remote they branch from `origin`'s copy, so they miss merges that are not pushed yet. Worktrees get no `.env`; building and testing need no keys.

**3. Start all builders in one message**, so they run at the same time: one Agent call per task, `model: "sonnet"`, `run_in_background: true`, no `isolation`. Write each agent's id in the Status column. Prompt:

> You build T3 only. Work only in `<absolute path>/.worktrees/T3`: start every shell command with `cd` to it and use absolute paths under it in file tools. Never touch the main checkout or another worktree. Read CLAUDE.md, then your card and "Rules on every card" in TASKS.md, then the parts of SPEC.md and CONTRACTS.md it names. Edit only what the card allows. Run `./check.sh photos` until it passes, commit on branch `T3`, never push. Reply with the check output, or with the Stop condition you met.

Permission prompts from the builders appear in this session; answer them, or the builder waits.

**4. When a builder replies**, check it stayed in its paths, then start its tester. Do not wait for the other builders.
```bash
git status --short                 # main checkout: must print nothing except TASKS.md
git diff --name-only main...T3     # only paths the card allows
git -C .worktrees/T3 status --short   # nothing uncommitted
```
Tester: Agent call with `model: "haiku"`, no `isolation`. The builder must be idle, because both would use the same `web/dist` and `data/`. Prompt:

> Test T3 only, in `<absolute path>/.worktrees/T3`. Run `./check.sh photos`, then the "Tester steps" on the T3 card, with the app started by `KOODU_TEST=1 KOODU_PORT=8003 ./dev.sh`. Move time with POST `/api/test/clock`. Use a separate browser context per person. Scratch scripts go only in `web/.tmp/`. Change nothing else. Stop the app you started. Reply PASS or FAIL with the full output.

**5. On FAIL**, use `SendMessage` to the same builder id with the full output. A finished builder wakes with its memory intact; one stopped by `TaskStop` or from `/tasks` cannot be woken, so never stop one. Then step 4 again.

**6. On PASS, merge**, one at a time:
```bash
git merge --no-ff T3 -m "Merge T3"
uv sync --locked && npm --prefix web ci
./check.sh photos                  # and the checks of tasks already merged in this phase
```
A merge conflict means someone left their paths: `git merge --abort` and find out who. If a check fails on `main`, send it to that task's builder, which fixes it on its branch; merge again before merging anyone else. After each merge, ask every unfinished builder to commit and run `git merge main` in its own worktree. Do not do it for them while they work.

**7. End the phase** when all its checks pass on `main`:
```bash
for T in T3 T4 T5; do git worktree remove ".worktrees/$T" && git branch -d "$T"; done
```
If git refuses, there is unmerged work: look, never force. Update Status, commit.

**Special cases**
- **A contract, test, shared file or dependency must change:** the builder stops. Let the others reach a commit, change it on `main` (a stronger model or the user, never the builder), commit, then have every builder run `git merge main`, `uv sync --locked` and `npm --prefix web ci`.
- **A bug in a task that is already merged:** make a worktree from `main` for it, and send it to that task's builder with the new path. It is tested and merged by the same steps.
- **T14's check runs alone**, after T12 and T13 are merged and with no other agent running: its load test measures speed. Its builder may see only the speed part fail before then. If R28 fails because of feature code, use the line above.
- **T16** edits files of T5, T6 and T11, so it runs only between phases, and each step only after the tasks it touches are merged.

## Phases

| Phase | Tasks, run together | Target | Gate to the next phase |
|---|---|---|---|
| 1 | T1 | 25 Dec | `foundation` |
| 2 | T2 | 26 Dec morning | `tests` |
| 3 | T3, T4, T5 | 26 Dec | `photos`, `plant`, `ai` |
| 4 | T6, T7, T8 | 27 Dec | `setup`, `stories`, `calls` |
| 5 | T9, T10, T11 | 28 Dec | `notify`, `wrapped`, `elder` |
| 6 | T12, T13, T14 | 29 Dec, midday | `demo`, `account`, `deploy` |
| 7 | T15 | 29 Dec, freeze 20:00 | `all`, human checks listed |
| 8 | T16 | When keys arrive, between phases | `live` |

30 Dec is for the demo video, fixes and submission only.

| Task | Check | Depends on | Phase | Status |
|---|---|---|---|---|
| T1 Foundation | `foundation` | none | 1 | done |
| T2 Acceptance tests | `tests` | T1 | 2 | done |
| T3 Camera, snaps, instants, inbox | `photos` | T2 | 3 | done |
| T4 Plant and daily tasks | `plant` | T2 | 3 | done |
| T5 Sarvam gateway and spend guard | `ai` | T2 | 3 | done |
| T6 Language, puppet, translation | `setup` | T5 | 4 | done |
| T7 Stories | `stories` | T3, T5 | 4 | done |
| T8 Group call | `calls` | T3, T4 | 4 | done |
| T9 Notifications and 4 pm | `notify` | T3, T6 | 5 | merged by the user's decision; `notify` FAILS: 12 tests crash in their own `push` helper (`group` given twice) |
| T10 Weekly wrapped | `wrapped` | T3, T4, T5 | 5 | done |
| T11 Grandparent call | `elder` | T3, T4, T5 | 5 | done |
| T12 Demo sandbox | `demo` | T7, T8, T9, T10, T11 | 6 | done |
| T13 Leaving, safety, settings | `account` | T3, T6, T7, T8, T10, T11 | 6 | done |
| T14 Hosting and load | `deploy` | T9, T10, T11 | 6 | done |
| T15 Integration | `all` | all above | 7 | merged; every part of `all` passes except the 12 `notify` tests of T9 |
| T16 Go live | `live` | T15 for full pass, and accounts | 8 | blocked: needs accounts |

## Rules on every card
- **Always read** CONTRACTS 1, 4 and 11 besides the sections the card names.
- **May edit** also includes the task's own `strings.en.json`.
- **Must not edit:** SPEC.md, CONTRACTS.md, TASKS.md, CLAUDE.md, README, `check.sh`, `content/`, dependency files and lockfiles, `tests/acceptance/`, `web/e2e/`, anything of another task, unless the card says so.
- **Same-phase tasks** are not there yet. Use what CONTRACTS 1 and 4 give you (slots, shared parts, stubs, shared functions) and prove your side only: a push is a `push_item` row, plant growth is a call to `plant.add`. The joined-up behaviour is tested in T2's integration tests.
- **World time:** where the feature uses time, it also works for a seeded sandbox world with an offset.
- **English length**, characters in `strings.en.json`, so the total stays under the SPEC Budget limit: core 1000, photos 500, plant 100, tasks 100, setup 900, stories 500, calls 250, notify 350, wrapped 200, elder 650, demo 200, account 1000.
- **Match** the prototype screen in `reference/prototype.html` for layout and flow, except where SPEC differs.
- **Stop if** a contract or test is wrong, a dependency is missing, or another task's file must change. Report it with 1 to 3 options.

---

## T1: foundation
- Covers: R3, R4, R26, R29
- May edit: everything except SPEC.md, CONTRACTS.md, TASKS.md, `content/`
- Build:
  1. Python project with uv, Vite app, `dev.sh` that opens one port only (web build in watch mode, served by the server; reload watches `server/` only), Dockerfile and `.dockerignore` (leaves out `.env`, `data/`, `.worktrees/`, `.claude/`) with a data volume, MIT licence, README with how to run it and which Sarvam products are used.
  2. The whole schema, all shared functions (CONTRACTS 4), scheduler, stream, config, and gateway **fakes** (CONTRACTS 5). Stubs only where CONTRACTS says T1 stubs. All later dependencies, because later tasks cannot add any: `fastapi uvicorn python-multipart tzdata sarvamai cryptography pywebpush livekit-api pillow httpx respx pytest ruff` and an async test plugin; `livekit-client`, `@sarvam/voice-agents-sdk`, a font per script, `@playwright/test`, `@axe-core/playwright`, `typescript`. Look up current versions.
  3. Sign-up, sign-in, groups, invites, My groups, the group screen with empty tiles, Stories tab, member list, Settings screen, every T1 slot, route and shared web part in CONTRACTS 1, `web/src/i18n/` runtime (`t()`, English merge, missing string shows English), design tokens and shared components (button, sheet, toast, header).
  4. Thin slice: two browsers sign up, one creates a group, the other joins by link, `events.record` runs, the member count updates live through the stream.
  5. Discovery of feature modules with no shared file to edit.
  6. `tests/acceptance/foundation/`, `web/e2e/foundation.spec.ts`, and the shared pytest and Playwright fixtures (CONTRACTS 11; fake clock, `make_user`, `make_group`, two signed-in browsers). Foundation tests must still pass once features fill the slots.
  7. Things later tasks test but cannot edit: the invite limit, a removed person's old link, a lock in `KOODU_DATA` so a second worker refuses to start, stop signal finishes jobs, security headers, `/test/clock`, web manifest with icons, a registered empty `web/public/sw.js`, and `web/.tmp/` in `.gitignore`.
- Riskiest assumption, test first: a camera capture made with `getUserMedia` uploads and comes back through SQLite and disk in Chromium with a fake camera, and 20 parallel writers do not produce "database is locked". Keep both as tests.
- Done when: `./check.sh foundation` passes
- Tester steps: start the app from the README on a clean clone; sign up in two browsers; join by link; try a wrong link
- Human check: open it on a phone on the same network
- May correct paths in `check.sh`; may not loosen what it checks
- Stop if: the riskiest assumption fails

## T2: acceptance tests
- Builder: a stronger model than Sonnet. Covers: tests for every requirement
- May edit: `tests/acceptance/`, `tests/content/` and `web/e2e/`, except the foundation's files; `tools/coverage.py`
- Build tests for every check from T3 to T15, against CONTRACTS only, never guessing at inner code. A check may use only its own task and tasks from earlier phases; other rows it needs are seeded, and behaviour that joins tasks of one phase goes in `integration.spec.ts`: a photo grows the plant, undo does not, See translation on a caption, reply and story, a spoken story, a call and a snap reach push, the wrapped pin, report from a photo. Every bullet under "Must prove" on the cards needs at least one test. `tools/coverage.py` fails if any R number in SPEC has no test.
- Tests for unbuilt features must fail now because the feature is missing (404 or element absent), not from a syntax or fixture error.
- Add `web/e2e/integration.spec.ts` (the SPEC demo, end to end) and wording tests for `content/` in `tests/content/` (rule 1, whole words), ids unique, every kind has a `plain` variant, English source at most 12,000 characters, and each `strings.en.json` within its length in "Rules on every card".
- Done when: `./check.sh tests` passes
- Tester steps: also run `./check.sh photos` and confirm it fails because photos are not built
- Stop if: a requirement cannot be tested through CONTRACTS

## T3: camera, snaps, instants, inbox
- Covers: R5, R6, R7, R8, R9, R10
- May edit: `server/koodu/features/photos/`, `web/src/features/photos/`
- Input and output: CONTRACTS 2 (T3 rows), 4, 8 (`clean`)
- Server re-encodes to WebP, at most 1280 px, and removes metadata. `photo_view` rows are written at send time with `policy.recipients`.
- Must prove: someone in three shared groups gets one instant; a snap reaches one group only; the sender gets 404 on image and open; a second open after close or 2 minutes gives 410; two simultaneous opens by one person still count as one; a non-member gets 404; no push row and no event other than `pile` for instants; undo leaves no trace; no API response says who opened or reacted; resending a `client_id` makes one photo; expiry works; a blocked person is left out both ways; the `photo` and `reply` limits return 429; the 4 pm camera always asks for the group.
- Fallback: gallery picker when there is no camera; retry on weak network
- Done when: `./check.sh photos` passes
- Tester steps: tap, hold, undo, open, react, reply, close, reopen
- Human check: real camera on one Android and one iPhone

## T4: plant and daily tasks
- Covers: R11, R12
- May edit: `server/koodu/plant.py`, `server/koodu/features/plant/`, `server/koodu/features/tasks/`, `web/src/features/plant/`, `web/src/features/tasks/`
- Input and output: CONTRACTS 2 (T4 rows), 4 (`plant.add`), 6
- Port the prototype's plant drawing. It takes `stage` and progress only.
- Must prove: the SPEC rule at each edge (0, 1, 2 sharers; call; stage changes at 1, 6, 15, 30); a photo undone or an account deleted never shrinks it; dates follow the group's timezone; everyone sees the same three tasks; no repeat in 7 days; another member's "done" is not visible anywhere; reaching a stage records an event and queues `stage`.
- Done when: `./check.sh plant` passes
- Tester steps: finish tasks as two people, watch the plant

## T5: Sarvam gateway and spend guard
- Covers: R25, R26
- May edit: `server/koodu/ai/`, `tools/spend.py` (prints the ledger by feature)
- Input and output: CONTRACTS 5; caps and prices from SPEC Budget, in one table in code
- First read `https://docs.sarvam.ai/api/developer-tools/build-with-ai.md`, then the page of each endpoint. Test with recorded-shape HTTP mocks; no live calls.
- Must prove: 50 parallel requests cannot pass a cap; an unknown result stays charged; a cache hit costs nothing; each failure (timeout, 402, 403, 429, 5xx, bad JSON) gives the listed fallback; set A and set B route to the right models; long text is split at the model's limit; the key appears in no log; a caption with instructions in it does not change the output shape.
- Done when: `./check.sh ai` passes
- Tester steps: none beyond the check

## T6: language, puppet, translation
- Covers: R1, R2, R24
- May edit: `server/koodu/features/setup/`, `web/src/features/setup/`, `web/src/i18n/`, `tools/i18n_build.py`, `tools/audio_build.py`
- Input and output: CONTRACTS 2 (T6 rows), 10; SPEC Languages
- Language list, puppet from the prototype, language in Settings, the working `SeeTranslation` (CONTRACTS 1), one font per script loaded on demand, right-to-left layout. `i18n_build.py` prints the expected cost and needs `--yes` to spend; it translates only new or changed strings, because the budget covers one full run.
- Write Hindi and Kannada catalogues now, marked `draft`.
- Must prove: 23 languages listed; changing language changes every visible string on the screens merged by phase 3; missing strings show English; placeholder damage is caught; set B hides voice and offers "Listen in…"; each puppet step can be skipped and works when speech returns `None`; the third answer is in no response; translate refuses content the caller cannot see.
- Done when: `./check.sh setup` passes
- Tester steps: complete setup in Kannada, then in Urdu
- Human check: Hindi and Kannada wording

## T7: stories
- Covers: R15, R16, R17
- May edit: `server/koodu/features/stories/`, `web/src/features/stories/`
- Input and output: CONTRACTS 2 (T7 rows)
- Deliveries are fixed when the story is posted. Moving someone applies from the next story. Before posting, show the author who gets which version.
- Must prove: each viewer gets exactly one version; responses for the two versions have the same fields, and nothing in any response, id, order or count reveals a level or a second version; circles are returned only to their owner; answering unlocks; text is not sent while locked; love and reply reach only the author; blocked people receive nothing; the `reply` limit returns 429; default is Wider.
- Done when: `./check.sh stories` passes
- Tester steps: three people, two versions, compare the screens

## T8: group call
- Covers: R13
- May edit: `server/koodu/features/calls/`, `web/src/features/calls/`
- Input and output: CONTRACTS 2 (T8 rows), 4
- Presence is ours in both modes: a person is gone after 25 seconds without a beat; the call ends when nobody is left. LiveKit gets a random identity per join and display names inside the room only. At most 8 people on video, others audio.
- Must prove: two starts at once open one call; others get a `call` hint and queued push; two accounts for 30 seconds count once a day; one account on two devices does not; after the call the database has no trace of who was in it; tapping an old notification shows the group with no "missed" text; blocked people do not see each other's name; the `call_start` limit returns 429; `livekit` without keys refuses to start; `fake` is labelled.
- Done when: `./check.sh calls` passes
- Tester steps: call with two browsers, leave, check the group
- Human check: sound between two phones once LiveKit keys exist

## T9: notifications and 4 pm
- Covers: R22, R23
- May edit: `server/koodu/features/notify/`, `web/src/features/notify/`, `web/public/sw.js`
- Input and output: CONTRACTS 2 (T9 rows), 4 (`notify_queue`), 8; SPEC Notification rules
- `call` pushes live 45 seconds; `chai` 1 hour; others 6 hours. Chai opens `/camera?ritual=1`.
- Must prove: each of rules 2 to 9 with the fake clock, across timezones; one chai per person even in many groups; restart at 16:10 still sends once; after 16:30 none; priority when capped; no caption or message text in any push; a sandbox sends none; a `call` item goes out at once, not at the next tick; a dead subscription is not retried; language follows the person; set B uses only `plain`.
- Done when: `./check.sh notify` passes
- Tester steps: allow notifications in Chromium, move the clock to 16:00
- Human check: push on a real iPhone and Android

## T10: weekly wrapped
- Covers: R14
- May edit: `server/koodu/features/wrapped/`, `web/src/features/wrapped/`
- Input and output: CONTRACTS 2 (T10 rows), 8
- Best moment = laughs + hearts from this group's members, not the owner; ties go to the earliest. "Most loved" is a different photo from "most laughs". Skip an award with no reactions. Titles: at most 4 words; from the caption, or the fixed list.
- "Send to group" shows through the `snaps` slot.
- Must prove: reactions from another group are not counted or shown; `no_reuse` and undone photos are absent; people without photos appear nowhere; no private reply affects it; only that week's members can open it or its images; building twice changes nothing; late start still builds; plant-only week sends no push; audio is made once per language on first tap.
- Done when: `./check.sh wrapped` passes
- Tester steps: seed a week, move to Saturday, play every slide

## T11: grandparent call
- Covers: R18, R19, R20, R21
- May edit: `server/koodu/features/elder/`, `web/src/features/elder/`
- Input and output: CONTRACTS 7 (build it exactly), 2 (T11 rows), 8; `content/elder-agent.md`, `content/elder.en.json`
- Order: state machine and `apply_outcome` with tests; `fake` handset from the prototype; `web`; `phone`. For `web` and `phone` first read `voice-agents/api/instant-outbound/create.md`, `api-reference/instant-outbound/webhook-payload.md`, `api-reference/analytics/attempts.md` and `voice-agents/deploy/sdks/web.md` on docs.sarvam.ai.
- Must prove: every row of the `apply_outcome` table; two workers at the same minute make one call; a webhook sent twice, late, or before our POST returns; a wrong secret; a lost webhook, with each lookup result; a POST timeout is not resent; restart in each state; nothing new means no call; retry happens once and only before 20:30; no private reply, reaction, story or caller name in the news; `no_reuse` respected; a caption with instructions stays data; a number not on the allowlist is never dialled; a sandbox never dials; budget refused; "stop" deletes the number; no response reveals an unanswered call; an in-app play does not grant phone consent.
- Done when: `./check.sh elder` passes
- Tester steps: play the call in Kannada, reply, ask for a call, play again with nothing new
- Human check: 20 scripts read by a Kannada speaker

## T12: demo sandbox
- Covers: R30, R26
- May edit: `server/koodu/features/demo/`, `web/src/features/demo/`, `content/demo/`
- Input and output: CONTRACTS 2 (T12 rows), 4 (`clock`), 8 (`tick`)
- Sample people act by calling the HTTP API inside the process with their own sessions, never by importing a feature.
- Seed the prototype's people, groups, captions and 4 weeks of history. Pictures are drawn illustrations, never photos of real people. Sample people act on their own: instants land, they join calls, they reply. Family starts one drop before a new stage.
- Must prove: two sandboxes never see each other; the controls return 404 for real accounts; the clock moves only that sandbox; Saturday builds wrapped; no push or dial leaves a sandbox; "Sample data" is always visible; clean-up removes everything after 48 hours; the `sandbox` limit returns 429.
- Done when: `./check.sh demo` passes
- Tester steps: SPEC Demo, steps 1 to 10
- Human check: the team watches it once as a judge would

## T13: leaving, safety, settings
- Covers: R27
- May edit: `server/koodu/features/account/`, `web/src/features/account/`
- Input and output: CONTRACTS 2 (T13 rows), 3
- Adds its parts through the `settings`, `member` and `content_menu` slots. It may delete and rewrite rows of every table (CONTRACTS 3), but not other tasks' code; `policy` already hides blocked people everywhere. Deleting an account also strips the person from stored `slides_json` and clears all `translate_user` and `wrapped_audio` cache, which has no owner column. Privacy page in plain words: what is kept and for how long, which model sees a photo, that the phone service records grandparent calls, and that Sarvam is used.
- Must prove: after deleting an account no row or file of that person remains except anonymous plant drops; their unopened photos vanish for others; the grandparent they added keeps working only if they are not the last member, otherwise it is deleted; a removed person cannot rejoin with an old link; blocking hides both ways in photos, stories and calls' names without telling the other (the names in the features were proved by T3, T7 and T8); leaving stops new photos at once.
- Done when: `./check.sh account` passes
- Tester steps: block, leave, remove, delete

## T14: hosting and load
- Covers: R28
- May edit: `deploy/`, `Dockerfile`, `.dockerignore`, `tools/load.py`, `tools/backup.sh`, README hosting section
- One container, one worker, volume at `/data`, HTTPS in front, daily database backup kept 3 days (so deleted data also leaves backups). The app side (headers, stop signal, single-worker lock, limits) exists already; this task proves it in the container.
- Must prove: the image builds and `/health` answers; data survives a restart; a second worker refuses to start; `tools/load.py` with 100 people for 3 minutes meets R28; limits return 429; no secret in the image.
- Done when: `./check.sh deploy` passes (needs a running Docker daemon)
- Tester steps: none beyond the check
- Stop if: R28 fails because of code outside its paths
- Human check: choose a host and deploy

## T15: integration
- Builder: one agent. Covers: all
- May edit: any code; not SPEC.md or CONTRACTS.md; tests only to add
- Run the full demo end to end in English and Kannada with no keys. Add the Hindi and Kannada drafts for strings written after T6. Remove duplicated code. Compare each screen with the prototype. Check R29 with an accessibility scan and 200% text. List every human check as NEEDS HUMAN.
- Done when: `./check.sh all` passes
- Stop if: a fix needs a contract change

## T16: go live
- When it may run: "Special cases" above. Build catalogues (step 3) only after the feature freeze.
- Status: blocked until the user has the accounts. Covers: R1, R18 to R21, R25 with real services
- May edit: `web/src/i18n/`, generated audio, `server/koodu/ai/`, `server/koodu/features/elder/`, `tests/live/`
- Steps, in order. Each prints its cost first and waits for the user's yes:
  1. In the Sarvam dashboard the user turns off auto-recharge, sets Model APIs to no retention and Voice Agents to 1 day, and enters the keys in `.env` themselves.
  2. One small call to each model; compare the cost with the dashboard.
  3. `tools/i18n_build.py --yes`, then `tools/audio_build.py --yes`. Commit the results.
  4. Create the agent from `content/elder-agent.md`. Test `web` in Kannada. Record in which language `message` comes back.
  5. After KYC, one call to a team phone on the allowlist: answered, not answered, hung up early, "stop".
  6. Only after a written TRAI answer: `ELDER_DIAL_PUBLIC=1`.
  7. LiveKit keys, two real phones.
- Done when: `./check.sh live` passes and the human checks in SPEC are signed off
- Stop if: ledger and dashboard differ by more than 10%

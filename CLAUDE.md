# This branch: rohits-version
- This is Rohit's own version. Read `ROHIT.md` first: where it differs from TASKS.md, SPEC.md or the rules below, it wins (one-task-per-session, the prototype's colours, and the drying plant do not apply here).
- Never push this work to `main` or `ui`.
- Light testing is enough: build, `tests/acceptance/rohit`, and the tests of what you touched.

# Commands
- Install: `uv sync && npm --prefix web ci && (cd web && npx playwright install chromium)`
- Run: `./dev.sh`, then http://localhost:8000 (made in T1; no keys needed)
- Check one task: `./check.sh NAME` (names are in TASKS.md)
- Check everything: `./check.sh all` (T15 only)

# Workflow
- Read "How phases run" in TASKS.md and your card, then the parts of SPEC.md and CONTRACTS.md it names. Words shown to users live in `content/`.
- Do one task per session. Edit only the paths your card allows.
- Run the task's check before saying it is done, and show the output.
- Never weaken, skip or delete a test or threshold to get a pass. A skipped test counts as a fail.
- If a Stop condition is met, stop and report the failure with 1 to 3 options.
- Report human checks as NEEDS HUMAN. Never mark them passed.
- Read reused code before building on it, including `reference/prototype.html`.
- Never write secrets, phone numbers or real photos into files, tests or logs.
- Testers run checks and report. They never edit.

# Sarvam
- Before writing code that calls Sarvam, read https://docs.sarvam.ai/api/developer-tools/build-with-ai.md and the endpoint's page (add `.md` to its URL). Do not work from memory.
- Never make a live call, place a phone call or build catalogues with `--yes` unless the user agreed to that spend in this session.

# Gotchas
- Time comes only from `clock.now()`. `datetime.now()` breaks the sandbox and the tests.
- One server process only. The scheduler and SQLite both depend on it.
- Never hold a database transaction open across a network call.
- Instants are silent: no toast, sound or push. The prototype shows a toast in one demo; do not copy it.
- Private by design: no response, log or screen may say who opened, joined, answered, skipped or did a task. When unsure, return less.
- Something a person may not see is 404, not 403.
- `reference/prototype.html` is for behaviour only. Do not copy its plum and gold colours or ship it.
- Odia is `od-IN` in the Sarvam APIs we use.
- iPhone: `getUserMedia` and push need HTTPS, and push needs Add to Home Screen. Safari records audio as MP4, Chrome as WebM.
- Worktrees: tests pick a free port. For `dev.sh` set `KOODU_PORT` to 8000 plus the task number. Data is in each worktree's own `./data`.

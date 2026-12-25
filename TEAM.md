# Two people, two computers

Who builds what, how the two halves meet, and the exact git commands. Task contents, dependencies and agent prompts are in TASKS.md.

**Person A** owns the GitHub repo. **Person B** is the teammate. Each uses their own computer, their own Claude login and their own GitHub login.

## 1. The split

| | Person A | Person B |
|---|---|---|
| Theme | Screens people share: photos, plant, calls, stories, wrapped, push | Tests, everything that speaks or translates, the grandparent call, the demo |
| Order | T1, T3, T4, T8, T7, T10, T9, T13, T14 | T2, T5, T6, T11, T12, T15 |
| Also | Hosting, accounts and keys, T16, demo video | Human checks of Hindi and Kannada with a speaker |

B has fewer cards but the heaviest ones. Take your cards in this order; a card may start when its "Start after" tasks in TASKS.md are merged. If your next card is blocked, take your next one that is not. If you run out, take a card from the other person's list, last one first, after they say yes in chat.

**While the foundation is being built**

| | A | B |
|---|---|---|
| Now | T1. First commits: Python project, full schema, test fixtures (CONTRACTS 11). Push, then tell B "fixtures ready" | T2, the parts that need no app: `tests/content/`, `tools/coverage.py`. Run them with `uv run --no-project --with pytest pytest tests/content` |
| After "fixtures ready" | Rest of T1, merge it | In the T2 worktree: `git fetch origin && git merge origin/T1`. Write the acceptance tests |
| After T1 is merged | Start T3, then T4, before the tests exist. Build from "Must prove" on the card; scratch tests go in `web/.tmp/`. They cannot be merged until T2 is merged and their check passes | Finish T2, merge it, start T5 |

## 2. Sync points

At each one, whoever merged last runs the listed checks on a fresh `main` (section 6), tags it, and both people update.

| | Exact condition | Checks on `main` | Tag | Target |
|---|---|---|---|---|
| S1 | T1 and T2 merged | `foundation`, `tests` | `phase-1` | 26 Dec 18:00 |
| S2 | T3, T4, T5 merged | `photos`, `plant`, `ai` | `phase-2` | 27 Dec 14:00 |
| S3 | T6 to T11 merged | `setup`, `stories`, `calls`, `notify`, `wrapped`, `elder` | `phase-3` | 28 Dec 23:00 |
| S4 | T12, T13, T14 merged | `demo`, `account`, `deploy` | `phase-4` | 29 Dec 13:00 |
| S5 | T15 merged | `all` | `phase-5` | 29 Dec 20:00, freeze |

A sync point is a safety check, not a wait: a card whose "Start after" tasks are merged can start before it. A check that fails on `main` comes before any new merge.

**Where one track waits for the other:** T3 and T4 need T2 to finish. T7 and T10 need T5. T9 needs T6. T6 needs T3 and T4 to finish. T11 needs T3 and T4. T13 needs T6 and T11. T12 needs all of T7 to T11. T14's check runs last, alone. Nothing else crosses.

## 3. Who owns what is shared

Only the owner changes it. The other asks in chat.

| Shared thing | Owner |
|---|---|
| SPEC, CONTRACTS, TASKS, TEAM, CLAUDE, README, dependency files and lockfiles, `.githooks/` | A |
| `check.sh`, `tests/`, `web/e2e/`, `content/`, `web/src/i18n/` | B |
| `main` | Nobody edits it directly. Each person merges their own pull requests, one at a time |
| The merge turn | Write "merging T4" in chat, then "done". One merge at a time |
| Sarvam and LiveKit keys, live calls, `./check.sh live` | A's computer only. The spend ledger is a local file, so live use on two computers would allow twice the cap |

**Changing a contract, a shared file or a dependency:** the owner makes a branch of its own (`contract-1`, `contract-2`), the other agrees in chat, merge it. Then every running builder commits and runs `git fetch origin && git merge origin/main && uv sync --locked && npm --prefix web ci`.

## 4. Claude Pro limits

Checked 25 Dec 2026.

- Pro has a five-hour session limit and a weekly limit across all models; the weekly one resets at a fixed time for your account ([Pro plan](https://support.claude.com/en/articles/8325606-what-is-the-pro-plan)).
- Claude chat and Claude Code share the same limits ([Claude Code on a plan](https://support.claude.com/en/articles/11145838-use-claude-code-with-your-pro-or-max-plan)). Keep other chats short this week.
- Every subagent sends its own requests on top of the main session ([costs](https://code.claude.com/docs/en/costs)). Three builders use a limit roughly three times as fast.
- Changing model does not help after a session or weekly limit. After an "Opus limit" or "Sonnet limit" message it does ([errors](https://code.claude.com/docs/en/errors)).
- We found no published number of hours or tokens for Claude Code on Pro. Measure it.

**How many builders:** one at a time per account, plus its tester. That is already two in parallel across the team. After your first full card, read `/usage`. Our rule of thumb, not Anthropic's: if the card and its tester used less than a third of a session, and the weekly bar is on pace to last until 29 Dec, run two. Never three. A's pairs: T3 with T4, T8 with T7, T10 with T9. B's pair: T6 with T11.

**Spend less:** set the main session to Sonnet with `/model`, since Claude Code may default to Opus on Pro; keep the stronger model for T2. One session per card, `/clear` after it is merged. Do not keep the main session chatting while builders work.

**Before you start:** `echo $ANTHROPIC_API_KEY` must print nothing. If it is set, Claude Code bills the API and not your plan. Usage credits cost extra money; leave them off unless you decide to pay.

**When a limit is hit**
1. Leave the session open. Recent versions wait and continue by themselves after the reset. A stopped builder can be resumed: "resume the T3 builder".
2. Reset within about an hour, or nobody is waiting for the card: wait. Do human checks meanwhile.
3. Otherwise hand it over. These commands need no Claude:
```bash
cd .worktrees/T3
git add -A && git commit -m "WIP T3: hand-off" && git push origin T3
gh pr create --draft --base main --head T3 --title "T3: camera, snaps, instants, inbox" \
  --body "HAND-OFF. Works: ... Left: ... Last check output: ..."
```
Write "T3 is yours" in chat and stop touching it. The other person:
```bash
git fetch origin
git worktree add --track -b T3 .worktrees/T3 origin/T3
(cd .worktrees/T3 && uv sync --locked && npm --prefix web ci)
```
Start a builder with the usual prompt plus: "T3 is half built. Read `git log origin/main..T3`, the diff and the pull request first, then continue." To hand it back: push, say so, and the first person runs `git pull --ff-only` in their worktree. One person per branch at any time.

If a **weekly** limit is hit, the other person takes over that track's remaining cards in order, and section 5's cuts start now.

## 5. Time, and what to cut

**This is an estimate, not a measurement.** No card has been built yet. By rough card size, the longer path (T1, T2, T5, T6, T11, T12, T15) is about 20 to 35 hours of agents running and people answering prompts. From the morning of 26 Dec to the freeze there are about 45 waking hours for each person. So everything can fit, but only if limits rarely stop you and most cards pass within two rounds. Expect to cut something. After T1 and T3 are merged, replace this with real hours.

**Cut in this order.** The user decides, at these times:

| If | Cut | The demo loses |
|---|---|---|
| S2 not reached by 27 Dec 20:00 | T16 step 5 and 6 (real phone calls). They wait for KYC and TRAI anyway | Nothing: the browser handset stays |
| | T14 load test for 100 people. Still deploy | Proof of R28 |
| S3 not close by 28 Dec 18:00 | T9: `spark`, `question`, backing off. Keep chai, snap, call, wrapped | Nothing visible |
| | T7: the second, closer version. One version for everyone | One line of the story |
| | T13: blocking and reporting. Keep leaving, deleting an account, and the privacy page. Then invite only people you know | Nothing in the demo |
| 29 Dec 12:00 and T12 is not merged | T8 real audio: calls stay "who is here" | Sound, labelled |

Never cut T2, T3, T4, T5, T11 in `fake` or `web` mode, T10, T12, T15, or the hosted link. At least one live Sarvam call must work before submission, because the hackathon requires a Sarvam product: T16 steps 1 to 3.

A cut is a contract change: A marks it in SPEC and TASKS, B removes the matching tests, in one pull request. Never skip or weaken a test to get past a check.

## 6. Git, step by step

On Windows run everything inside WSL2: the scripts need bash. Install `git`, `gh`, `uv`, Node and Claude Code.

### Set up once
Both people, on their own computer. To keep your email out of a public history, use the `noreply` address shown at github.com/settings/emails:
```bash
git config --global user.name "YOUR NAME"
git config --global user.email "YOUR_NOREPLY_ADDRESS"
gh auth login        # GitHub.com, HTTPS, log in with a browser
gh auth setup-git
```
Person A, in the `koodu` folder that contains `.git`:
```bash
git status --short                 # must print nothing
git ls-files | grep -iE '\.env|\.jpe?g|\.heic|^data/'   # must print nothing
gh repo create koodu --public --source . --remote origin --push
git config core.hooksPath .githooks
git config pull.ff only
gh repo edit --enable-squash-merge=false --enable-rebase-merge=false --delete-branch-on-merge=false
gh api -X PUT "repos/{owner}/{repo}/collaborators/TEAMMATE_LOGIN"
```
Leave `{owner}` and `{repo}` as they are: `gh` fills them in. Merge commits only, because squash and rebase would break the undo steps below.

Person B accepts the invitation (email, or github.com/OWNER/koodu/invitations), then:
```bash
gh repo clone OWNER/koodu && cd koodu
git config core.hooksPath .githooks
git config pull.ff only
```

### Protect the repo, person A, once
Rulesets are free on public repos ([GitHub](https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets)). These three have no bypass list.
```bash
# main changes only through a pull request
gh api -X POST "repos/{owner}/{repo}/rulesets" --input - <<'JSON'
{"name":"main by pull request","target":"branch","enforcement":"active","bypass_actors":[],
 "conditions":{"ref_name":{"include":["~DEFAULT_BRANCH"],"exclude":[]}},
 "rules":[{"type":"pull_request","parameters":{"required_approving_review_count":0,
  "dismiss_stale_reviews_on_push":false,"require_code_owner_review":false,"require_last_push_approval":false,
  "required_review_thread_resolution":false,"allowed_merge_methods":["merge"]}}]}
JSON
# no branch can be force-pushed or deleted
gh api -X POST "repos/{owner}/{repo}/rulesets" --input - <<'JSON'
{"name":"never lose a branch","target":"branch","enforcement":"active","bypass_actors":[],
 "conditions":{"ref_name":{"include":["~ALL"],"exclude":[]}},
 "rules":[{"type":"non_fast_forward"},{"type":"deletion"}]}
JSON
# tags stay where they are
gh api -X POST "repos/{owner}/{repo}/rulesets" --input - <<'JSON'
{"name":"never move a tag","target":"tag","enforcement":"active","bypass_actors":[],
 "conditions":{"ref_name":{"include":["~ALL"],"exclude":[]}},
 "rules":[{"type":"non_fast_forward"},{"type":"deletion"}]}
JSON
```
If a command is refused, make the same rule at Settings, Rules, Rulesets. Then prove it works:
```bash
git commit --allow-empty -m "should be refused" && git push origin main    # must be rejected
git reset --hard origin/main       # drops that empty commit
```
No approval is required, so nobody waits for a sleeping teammate. GitHub does not run our checks; the person merging does, below. Also turn on secret scanning and push protection at Settings, Advanced Security, if they are offered.

### Start a task
From the main folder, which stays on `main` and is never edited:
```bash
git switch main && git pull
git worktree add --no-track -b T3 .worktrees/T3 origin/main
git -C .worktrees/T3 push -u origin T3
(cd .worktrees/T3 && uv sync --locked && npm --prefix web ci)
```

### Commit and push
Commit after every working piece, at least every 30 minutes, and push every commit. Unpushed work exists on one laptop only. Unfinished code is fine on a task branch.
```bash
git add -A && git status --short   # look at the list
git commit -m "T3: undo within 5 seconds" && git push origin T3
```
Merge at least one pull request into `main` every day, because commits on side branches may not count towards the hackathon's daily commits (not confirmed).

### Merge a task
After the tester says PASS. Write "merging T3" in chat first.
```bash
cd .worktrees/T3
git fetch origin && git merge origin/main
uv sync --locked && npm --prefix web ci
./check.sh photos                  # must end with PASS
git diff --name-only origin/main...T3   # only paths the card allows
git push origin T3
gh pr create --base main --head T3 --title "T3: camera, snaps, instants, inbox" --body "./check.sh photos: PASS"
# merges only if main has not moved since you ran the check
git fetch origin && git merge-base --is-ancestor origin/main T3 \
  && gh pr merge T3 --merge --match-head-commit "$(git rev-parse T3)" || echo "NOT MERGED: start again from git fetch"
```
If a draft pull request exists already, use `gh pr ready T3` in place of `gh pr create`. Write "done" in chat. Then, in every other worktree on both computers, once its builder has committed:
```bash
git fetch origin && git merge origin/main && uv sync --locked && npm --prefix web ci
```

### Tag a sync point
```bash
git switch main && git pull
uv sync --locked && npm --prefix web ci
for C in photos plant ai; do ./check.sh "$C" || break; done     # the checks of that sync point
git tag -a phase-2 -m "Phase 2: photos, plant, ai pass" && git push origin phase-2
git bundle create ~/koodu-phase-2.bundle --all     # a complete offline copy of the repo
```
Both people make the bundle. `git clone ~/koodu-phase-2.bundle` restores it.

### A conflict
The split leaves no file to two people, so a conflict means someone left their paths. Look before fixing:
```bash
git diff --name-only --diff-filter=U                 # the files
git log --merge --oneline --left-right               # < yours, > main's
```
- Not your file: keep main's version. `git checkout --theirs PATH && git add PATH`
- Your file: open it, keep what both sides need, delete the `<<<<<<<`, `=======` and `>>>>>>>` lines, `git add PATH`.
- A lockfile: take main's version as above, then ask A to add your dependency.
- Not sure: `git merge --abort` puts everything back. Ask the other person.

Finish with `git commit --no-edit`, run your check, push. Never let an agent resolve a conflict in the other person's file.

### Undo a bad merge
Never reset `main`. Reverting adds a commit, so nothing is lost.
```bash
git fetch origin
git log origin/main --merges --first-parent --oneline -5       # find the merge
git worktree add --no-track -b revert-T5 .worktrees/revert-T5 origin/main
cd .worktrees/revert-T5
git revert -m 1 --no-edit MERGE_COMMIT
git push -u origin revert-T5
gh pr create --base main --head revert-T5 --title "Revert T5" --body "Why: ..."
gh pr merge revert-T5 --merge
```
**To land T5 again, in this order.** Merging `main` first removes T5's code from its own branch; that is expected, and the second command brings it back:
```bash
git worktree add .worktrees/T5 T5        # only if you removed it after the merge
cd .worktrees/T5 && git fetch origin && git merge origin/main
git revert --no-edit REVERT_COMMIT       # the "Revert ..." commit, not the merge
# now fix the bug, then "Merge a task"
```

### Get lost work back
Do nothing else first. Never run `git gc` or `git clean`.

| Lost | Command |
|---|---|
| A commit, after a reset or a bad merge | `git reflog`, find it, `git branch rescue-1 COMMIT`, `git merge rescue-1` |
| A file deleted or broken, not committed | `git restore PATH` |
| An older version of a file | `git log --oneline -- PATH`, `git restore --source=COMMIT -- PATH` |
| A local branch | `git fetch origin && git switch -c T3 origin/T3` |
| A worktree folder | `git worktree prune && git worktree add .worktrees/T3 T3` |
| Work that was added but never committed | `git fsck --lost-found`, then look in `.git/lost-found/other/` |
| The laptop | `gh repo clone OWNER/koodu`. Everything pushed is there |
| The push was rejected | `git pull --no-rebase`, check, push. Never `--force` |

Git does not protect work never added, `.env` or `data/`. A keeps `.env` values in a password manager.

### Secrets and private data
The repo is public: whatever is pushed must be treated as seen.
- Never in git, a test, a log, a pull request or a screenshot: keys, `.env`, real phone numbers, photos of real people. Tests use numbers like `+91 55500 00012`; sample pictures are drawn.
- `.githooks/pre-commit` blocks the common cases. It is a net with holes, so still read `git status`. Never use `--no-verify`.
- Keys go only into `.env` on A's computer, typed by A, never pasted into a Claude chat.

**A secret is in a commit that is not pushed:**
```bash
git reset --soft origin/T3               # keeps your work, drops the unpushed commits
git restore --staged PATH                # then remove the secret from that file
git add -A && git commit -m "T3: ..."
```
**A key was pushed:**
1. Make a new key and delete the old one in the provider's dashboard, now. This is the only real fix. Check the dashboard for use you do not recognise.
2. Remove it from the file in a new commit. With the old key dead, history can stay as it is ([GitHub](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository)).

**A phone number or a family photo was pushed:** it cannot be revoked. Both people stop and push what they have. Make a bundle. Together, follow the GitHub page above: `git filter-repo`, switching off the "never lose a branch" ruleset for that one push, a request to GitHub Support, and fresh clones for both. Copies others made remain, so tell the person it belongs to.

## 7. A day
1. Both: `git switch main && git pull`, read `gh pr list`, look at `/usage`, say in chat which card you are on.
2. Work. Push every commit. Merge when a card passes.
3. Before sleep: everything pushed, at least one merge into `main` that day, chat says where each card stands. `git status --short` is empty in every worktree.

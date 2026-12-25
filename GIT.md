# Version control

Do not lose work: commit after every working step, push after every commit.

## Set up once, in the `koodu` folder
    git status --short                        # must print nothing
    gh auth login && gh auth setup-git
    gh repo create koodu --public --source . --remote origin --push
    git config core.hooksPath .githooks       # blocks keys, phone numbers, photos
    git config pull.ff only

## Every day
    git add -A && git status --short          # read the list
    git commit -m "what changed" && git push origin HEAD

Task branches, merging and worktrees: TASKS.md, "Running a parallel phase".
Push each task branch too: `git push -u origin T3`.

## Tag a finished phase (a point you can return to)
    git tag -a phase-2 -m "phase 2 passes" && git push origin phase-2

## Undo and recover
| Problem | Command |
|---|---|
| Bad merge on main | `git revert -m 1 MERGE_COMMIT`, then `git push`. To bring the task back later, first revert that revert |
| Conflict you are unsure about | `git merge --abort` |
| Broken file, not committed | `git restore PATH` |
| Commit seems gone | `git reflog`, then `git branch rescue COMMIT` |
| Laptop lost | `gh repo clone OWNER/koodu` |

Never force-push. Never run `git clean` while something is missing.

## Secrets
The repo is public. Keys stay in `.env`, which is never committed. If a key is pushed,
delete it in the provider's dashboard and make a new one at once.

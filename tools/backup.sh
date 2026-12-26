#!/usr/bin/env bash
# Daily copy of the database. Safe while the server runs: SQLite's backup API reads one
# consistent state, including what is still in the WAL file. Run it once a day, e.g.
#   docker exec koodu bash /app/tools/backup.sh
#
# Copies go to $KOODU_DATA/backups as koodu-YYYY-MM-DD.db (UTC date). Three days are kept
# (today, yesterday, the day before), so deleted data leaves the backups too.
# Photo, audio and key files are not copied; see "Hosting" in README.md.
set -euo pipefail
umask 077

data="${KOODU_DATA:-./data}"
python=/app/.venv/bin/python
[ -x "$python" ] || python="$(command -v python3 || command -v python)"

exec "$python" - "$data" <<'PY'
import datetime, os, pathlib, sqlite3, sys

data = pathlib.Path(sys.argv[1])
source_path, backups = data / "koodu.db", data / "backups"
backups.mkdir(parents=True, exist_ok=True)
# The real date on purpose: this is the machine's daily file, not the app's clock.
today = datetime.datetime.now(datetime.UTC).date()
oldest = f"koodu-{today - datetime.timedelta(days=2)}.db"

# Old copies go first, so they go even if today's copy fails.
for old in backups.glob("koodu-*.db"):
    if old.name < oldest:
        old.unlink()
for partial in backups.glob("*.partial*"):
    partial.unlink()

if not source_path.is_file():
    sys.exit(f"backup failed: no database at {source_path}")
target = backups / f"koodu-{today}.db"
partial = target.with_suffix(".partial")
source = sqlite3.connect(source_path, timeout=30)
copy = sqlite3.connect(partial)
try:
    source.backup(copy)
    copy.execute("PRAGMA journal_mode = DELETE")  # one file, no -wal beside it
    state = copy.execute("PRAGMA quick_check").fetchone()[0]
finally:
    copy.close()
    source.close()
if state != "ok":
    partial.unlink()
    sys.exit("backup failed: the copy did not pass SQLite's check")
os.replace(partial, target)
print(f"backed up to {target}")
PY

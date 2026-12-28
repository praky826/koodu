"""tools/backup.sh: what people keep is in the backup, and what they delete leaves it."""

import datetime
import os
import subprocess
import sys
from pathlib import Path

from koodu import config, db

SCRIPT = Path(__file__).resolve().parents[3] / "tools" / "backup.sh"


def back_up() -> Path:
    """The Python inside the script, so that this also runs where there is no bash."""
    code = SCRIPT.read_text(encoding="utf-8").split("<<'PY'\n")[1].rsplit("\nPY", 1)[0]
    data = config.settings().data
    subprocess.run([sys.executable, "-", str(data)], input=code, text=True, check=True)
    return data / "backups"


def test_kept_files_are_backed_up_and_deleted_ones_leave(new_client):
    data = config.settings().data
    (data / "kept").mkdir(exist_ok=True)
    (data / "photos").mkdir(exist_ok=True)
    for name in ("kept/one.wav", "kept/two.webp", "photos/once.webp"):
        (data / name).write_bytes(b"x")
    with db.write() as conn:
        for name in ("kept/one.wav", "kept/two.webp", "photos/once.webp"):
            conn.execute("INSERT INTO media_file(file, mime) VALUES (?, '')", (name,))
    backups = back_up()

    def there():
        return sorted(p.name for p in (backups / "kept").iterdir())

    assert there() == ["one.wav", "two.webp"]  # not the photo that opens once

    with db.write() as conn:
        conn.execute("DELETE FROM media_file WHERE file = 'kept/one.wav'")
    (data / "kept" / "one.wav").unlink()
    today = datetime.datetime.now(datetime.UTC).date()
    yesterday = backups / f"koodu-{today - datetime.timedelta(days=1)}.db"
    os.replace(backups / f"koodu-{today}.db", yesterday)
    back_up()
    assert there() == ["one.wav", "two.webp"]  # yesterday's copy still needs it
    os.replace(yesterday, backups / f"koodu-{today - datetime.timedelta(days=3)}.db")
    back_up()
    assert there() == ["two.webp"]

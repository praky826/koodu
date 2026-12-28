"""Pictures and sound that people chose to keep in Koodu. Never public: each feature checks
who may see a file before it calls `reply`.

Every file has a `media_file` row with its owner, so deleting an account takes the files.
"""

from __future__ import annotations

from fastapi.responses import Response

from koodu import config
from koodu.db import Conn
from koodu.errors import ApiError
from koodu.ids import new_id

HEADERS = {"Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff"}


def keep(data: bytes, extension: str) -> str:
    """Write a file; give back its path relative to KOODU_DATA. Call before the transaction."""
    relative = f"kept/{new_id()}.{extension}"
    target = config.settings().data / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return relative


def own(conn: Conn, file: str, owner_id: str, mime: str) -> None:
    conn.execute(
        "INSERT INTO media_file(file, owner_id, mime) VALUES (?, ?, ?)", (file, owner_id, mime)
    )


def owned(conn: Conn, file: str) -> bool:
    return bool(conn.execute("SELECT 1 FROM media_file WHERE file = ?", (file,)).fetchone())


def drop(conn: Conn, *files: str | None) -> None:
    """Remove files once the transaction has committed."""
    gone = [f for f in files if f]
    conn.executemany("DELETE FROM media_file WHERE file = ?", [(f,) for f in gone])
    conn.after_commit(lambda: discard(*gone))


def discard(*files: str | None) -> None:
    for file in files:
        if file:
            (config.settings().data / file).unlink(missing_ok=True)


def reply(conn: Conn, file: str | None) -> Response:
    row = conn.execute("SELECT mime FROM media_file WHERE file = ?", (file,)).fetchone()
    if row is None:
        raise ApiError(404)
    try:
        data = (config.settings().data / file).read_bytes()
    except FileNotFoundError:
        raise ApiError(404) from None
    return Response(data, media_type=row["mime"], headers=HEADERS)

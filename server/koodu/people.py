"""A person as others in their courtyards see them: a photo, and what the viewer calls them."""

from __future__ import annotations

from koodu.db import Conn


def photo_url(conn: Conn, user_id: str) -> str | None:
    row = conn.execute("SELECT version FROM avatar WHERE user_id = ?", (user_id,)).fetchone()
    return f"/api/people/{user_id}/photo?v={row['version']}" if row else None


def called(conn: Conn, viewer_id: str, person_id: str) -> str | None:
    """The viewer's own word for them, like "Paati". Nobody else is ever shown it."""
    row = conn.execute(
        "SELECT word FROM called WHERE user_id = ? AND person_id = ?", (viewer_id, person_id)
    ).fetchone()
    return row["word"] if row else None

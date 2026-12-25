"""The plant, as the rest of the server sees it. The foundation stubs it; T4 completes it."""


def add(db, group_id: str, user_id: str | None, source: str) -> None:
    """source: photo | task | call. user_id is None only for a call. Does nothing yet."""


def state(db, group_id: str) -> tuple[int, int, int | None]:
    """(stage, drops, next_at)."""
    return (0, 0, 1)

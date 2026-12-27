"""SQLite access. WAL, foreign keys on, every write in BEGIN IMMEDIATE (CONTRACTS 3).

    with db.read() as conn:  ...      # queries
    with db.write() as conn: ...      # one transaction; nested calls join it

Never hold a write open across a network call.
"""

from __future__ import annotations

import logging
import sqlite3
from collections.abc import Callable, Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from pathlib import Path

from koodu import config, migrate, schema

log = logging.getLogger("koodu.db")

BUSY_TIMEOUT_S = 30


class Conn(sqlite3.Connection):
    """A connection that knows its transaction and what to run after it commits."""

    world_id: str | None = None  # set by the scheduler on the connection it gives a job

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._after: list[Callable[[], None]] | None = None

    @property
    def writing(self) -> bool:
        return self._after is not None

    def after_commit(self, fn: Callable[[], None]) -> None:
        """Run fn once the current transaction commits, or now if there is none."""
        if self._after is None:
            fn()
        else:
            self._after.append(fn)

    @contextmanager
    def tx(self) -> Iterator[Conn]:
        if self.writing:
            yield self
            return
        self.execute("BEGIN IMMEDIATE")
        self._after = []
        token = _writer.set(self)
        try:
            yield self
            self.execute("COMMIT")
            hooks = self._after
        except BaseException:
            if self.in_transaction:
                self.execute("ROLLBACK")
            raise
        finally:
            _writer.reset(token)
            self._after = None
        for hook in hooks:
            try:
                hook()
            except Exception:
                log.exception("after-commit hook failed")


_writer: ContextVar[Conn | None] = ContextVar("koodu_writer", default=None)


def current_write() -> Conn | None:
    return _writer.get()


def path() -> Path:
    return config.settings().data / "koodu.db"


def connect() -> Conn:
    conn = sqlite3.connect(
        path(),
        timeout=BUSY_TIMEOUT_S,
        isolation_level=None,
        check_same_thread=False,
        factory=Conn,
    )
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    conn.execute("PRAGMA synchronous = NORMAL")
    conn.execute("PRAGMA secure_delete = ON")  # what is deleted or replaced leaves no bytes behind
    return conn


def init() -> None:
    path().parent.mkdir(parents=True, exist_ok=True)
    conn = connect()
    try:
        conn.execute("PRAGMA journal_mode = WAL")
        migrate.run(conn)
        conn.executescript(schema.SQL)
    finally:
        conn.close()


@contextmanager
def read() -> Iterator[Conn]:
    current = _writer.get()
    if current is not None:
        yield current
        return
    conn = connect()
    try:
        yield conn
    finally:
        conn.close()


@contextmanager
def write() -> Iterator[Conn]:
    current = _writer.get()
    if current is not None:
        yield current
        return
    conn = connect()
    try:
        with conn.tx():
            yield conn
    finally:
        conn.close()

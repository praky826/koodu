"""Riskiest assumption, part 2: 20 parallel writers never see "database is locked"."""

import threading

import pytest

from koodu import config, db


@pytest.fixture
def database(tmp_path):
    config.use(config.load({"KOODU_DATA": str(tmp_path), "KOODU_TEST": "1"}))
    db.init()


@pytest.mark.covers("R28")
def test_twenty_parallel_writers_are_not_locked_out(database):
    writers, rounds = 20, 25
    start = threading.Barrier(writers)
    errors: list[BaseException] = []

    def write(n: int) -> None:
        try:
            start.wait(timeout=30)
            for i in range(rounds):
                # read, then write: the pattern that deadlocks without BEGIN IMMEDIATE
                with db.write() as conn:
                    conn.execute("SELECT count(*) FROM rate").fetchone()
                    conn.execute(
                        "INSERT INTO rate(name, who, window_start, n) VALUES ('t', ?, ?, 1)",
                        (str(n), str(i)),
                    )
                    conn.execute(
                        "INSERT INTO rate(name, who, window_start, n) VALUES ('all', 'x', 'w', 1)"
                        " ON CONFLICT(name, who, window_start) DO UPDATE SET n = n + 1"
                    )
        except BaseException as error:  # noqa: B036 - reported below
            errors.append(error)

    threads = [threading.Thread(target=write, args=(n,)) for n in range(writers)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join(timeout=120)

    assert errors == []
    assert not any(t.is_alive() for t in threads)
    with db.read() as conn:
        assert conn.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert conn.execute("SELECT n FROM rate WHERE name = 'all'").fetchone()[0] == 500
        assert conn.execute("SELECT count(*) FROM rate WHERE name = 't'").fetchone()[0] == 500

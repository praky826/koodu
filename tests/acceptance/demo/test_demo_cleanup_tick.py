"""One pass of the scheduler goes on when a sandbox is removed under it (CONTRACTS 8)."""

import asyncio

import pytest
from helpers import rows, run
from koodu import scheduler


@pytest.mark.covers("R30")
def test_a_pass_survives_a_sandbox_that_has_just_gone(make_world, make_user, fake_clock):
    real = make_user("Amma")
    gone = make_world()
    run("DELETE FROM world WHERE id = ?", gone)
    asyncio.run(scheduler.tick(gone))  # listed before it went: nothing fails
    assert rows("SELECT 1 FROM job WHERE world_id = ?", gone) == []
    asyncio.run(scheduler.tick())
    assert rows("SELECT 1 FROM app_user WHERE id = ?", real.id)

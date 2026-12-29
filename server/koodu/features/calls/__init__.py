"""Call the whole group (R13): who is there now, the ring, and nothing kept afterwards."""

from koodu.features.calls import presence, tape
from koodu.features.calls.routes import router

router.include_router(tape.router)
jobs = [*presence.jobs, *tape.jobs]

__all__ = ["jobs", "router"]

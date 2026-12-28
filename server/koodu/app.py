"""The application: one process that serves the API and the built web app."""

from __future__ import annotations

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

from koodu import ai, config, db, features, scheduler, stream, web
from koodu.core import accounts, groups, jobs, live, testing
from koodu.errors import CODES, ApiError
from koodu.lock import DataLock
from koodu.middleware import Guard
from koodu.ranges import Ranges


def _error(status: int, message_key: str | None = None) -> JSONResponse:
    return JSONResponse(ApiError(status, message_key).body(), status_code=status)


def create_app(settings: config.Settings | None = None, *, run_scheduler: bool = True) -> FastAPI:
    """Raises ConfigError with a clear message when the settings cannot work."""
    settings = config.use(settings or config.load())
    ai.check_ready(settings)
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)  # it logs full addresses
    found = features.discover()

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        lock = DataLock(settings.data)
        lock.acquire()
        try:
            db.init()
            scheduler.register(jobs.jobs)
            for feature in found:
                scheduler.register(getattr(feature, "jobs", []))
            scheduler.recover()
            stream.open_streams()
            stop = asyncio.Event()
            loop = asyncio.create_task(scheduler.run(stop)) if run_scheduler else None
            try:
                yield
            finally:
                stream.close_all()
                stop.set()
                if loop:
                    await loop  # a job that is running finishes first
        finally:
            lock.release()

    app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)
    app.add_middleware(Ranges)
    app.add_middleware(Guard)  # outermost

    @app.exception_handler(ApiError)
    async def api_error(request: Request, error: ApiError):
        return JSONResponse(error.body(), status_code=error.status)

    @app.exception_handler(RequestValidationError)
    async def invalid(request: Request, error: RequestValidationError):
        return _error(400)

    @app.exception_handler(HTTPException)
    async def http_error(request: Request, error: HTTPException):
        status = 404 if error.status_code == 405 else error.status_code
        return _error(status if status in CODES else 400)

    routers = [accounts.router, groups.router, live.router]
    if settings.test:
        routers.append(testing.router)
    routers += [f.router for f in found if hasattr(f, "router")]
    for router in routers:
        app.include_router(router, prefix="/api")
    app.include_router(web.router)  # last: it catches every other address
    return app

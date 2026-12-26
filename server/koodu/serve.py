"""Start the server: python -m koodu.serve [--reload]. Always one process."""

from __future__ import annotations

import argparse
import sys

import uvicorn

from koodu import ai, config, stream


class Server(uvicorn.Server):
    def handle_exit(self, sig, frame):
        stream.close_all()  # open streams would otherwise hold up the shutdown
        super().handle_exit(sig, frame)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--reload", action="store_true", help="restart when server/ changes")
    args = parser.parse_args()
    try:
        settings = config.load()
        ai.check_ready(settings)
    except config.ConfigError as error:
        sys.exit(f"Koodu cannot start: {error}")

    options = dict(
        factory=True,
        host=settings.host,
        port=settings.port,
        workers=1,
        access_log=False,  # it would log invite tokens; koodu.middleware logs instead
        timeout_graceful_shutdown=20,
        # Longer than a proxy keeps an idle connection (Caddy: 2 minutes), so that a request
        # is never sent just as we close it, which would lose the request.
        timeout_keep_alive=150,
    )
    print(f"Koodu on {settings.origin}", flush=True)
    if args.reload:
        options["timeout_graceful_shutdown"] = 2
        uvicorn.run(
            "koodu.app:create_app",
            reload=True,
            reload_dirs=[str(config.ROOT / "server")],
            **options,
        )
        return
    server = Server(uvicorn.Config("koodu.app:create_app", **options))
    server.run()
    if not server.started:
        sys.exit(3)


if __name__ == "__main__":
    main()

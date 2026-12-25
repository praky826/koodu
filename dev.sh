#!/usr/bin/env bash
# One port: the web app is rebuilt on change and served by the server, which restarts
# when server/ changes. No keys needed. KOODU_PORT and friends: see README.
set -euo pipefail
cd "$(dirname "$0")"
command -v uv >/dev/null || { echo "uv is not on PATH: https://docs.astral.sh/uv/" >&2; exit 1; }
uv sync --locked
[ -d web/node_modules ] || npm --prefix web ci
(cd web && node node_modules/vite/bin/vite.js build) # so the page is there from the first request
(cd web && exec node node_modules/vite/bin/vite.js build --watch) &
watcher=$!
trap 'kill "$watcher" 2>/dev/null || true' EXIT INT TERM
uv run python -m koodu.serve --reload

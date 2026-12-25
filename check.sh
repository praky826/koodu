#!/usr/bin/env bash
# One named check per task. Anything not written yet fails.
set -euo pipefail
cd "$(dirname "$0")"

TASKS="foundation photos plant ai setup stories calls notify wrapped elder demo account deploy"

not_ready() { echo "NOT IMPLEMENTED: $1" >&2; exit 1; }

# Tests never use real services, whatever is in .env. Set-but-empty beats .env (CONTRACTS 9).
MODES="SARVAM_MODE VOICE_MODE CALL_MODE"
SECRETS="SARVAM_API_KEY SARVAM_AGENT_KEY LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET ELDER_DIAL_ALLOWLIST"
for v in $MODES; do export "$v=fake"; done
for v in $SECRETS; do export "$v="; done
export ELDER_DIAL_PUBLIC=0
export UV_LOCKED=1 # a changed dependency list without its lockfile fails instead of re-locking

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

# Each test run gets its own port and data, so worktrees can run checks at the same time.
isolated() {
  local port data
  port="$(uv run python -c 'import socket; s = socket.socket(); s.bind(("127.0.0.1", 0)); print(s.getsockname()[1])')"
  data="$(mktemp -d "$TMP/data.XXXXXX")"
  env KOODU_TEST=1 KOODU_PORT="$port" KOODU_ORIGIN="http://localhost:$port" KOODU_DATA="$data" "$@"
}

run_pytest() { # path; skipped or expected-to-fail tests count as failures
  local log; log="$(mktemp "$TMP/log.XXXXXX")"
  isolated uv run pytest "$1" -q -rsxX 2>&1 | tee "$log"
  if grep -Eq '[0-9]+ (skipped|xfailed|xpassed)' "$log"; then
    echo "FAIL: skipped or xfail tests in $1" >&2; exit 1
  fi
}

run_e2e() { # spec name, or nothing for all
  local log; log="$(mktemp "$TMP/log.XXXXXX")"
  (cd web && isolated npx playwright test --config e2e/playwright.config.ts ${1:+"e2e/$1.spec.ts"} --forbid-only --reporter=list) 2>&1 | tee "$log"
  if grep -Eq '[0-9]+ (skipped|flaky|did not run)' "$log"; then
    echo "FAIL: skipped or flaky browser tests" >&2; exit 1
  fi
}

static() {
  uv run ruff check server tests tools
  npm --prefix web run typecheck
  npm --prefix web run build
}

task() {
  [ -d "tests/acceptance/$1" ] || not_ready "$1"
  if [ ! -f "tests/acceptance/$1/NO_E2E" ] && [ ! -f "web/e2e/$1.spec.ts" ]; then not_ready "$1 (browser test)"; fi
  static
  run_pytest "tests/acceptance/$1"
  if [ -d tests/content ]; then run_pytest tests/content; fi # from T2 on; merged strings can break it
  if [ ! -f "tests/acceptance/$1/NO_E2E" ]; then run_e2e "$1"; fi
}

case "${1:-all}" in
  foundation|photos|plant|ai|setup|stories|calls|notify|wrapped|elder|demo|account|deploy)
    task "$1" ;;
  tests) # T2: the tests exist, load, and cover every requirement. They need not pass yet.
    [ -f tools/coverage.py ] || not_ready tests
    for t in $TASKS; do
      [ -d "tests/acceptance/$t" ] || not_ready "tests for $t"
      if [ ! -f "tests/acceptance/$t/NO_E2E" ] && [ ! -f "web/e2e/$t.spec.ts" ]; then not_ready "browser test for $t"; fi
    done
    [ -f web/e2e/integration.spec.ts ] || not_ready "integration browser test"
    uv run pytest tests/acceptance --collect-only -q
    (cd web && isolated npx playwright test --config e2e/playwright.config.ts --list)
    uv run python tools/coverage.py
    [ -d tests/content ] || not_ready "tests for content/"
    run_pytest tests/content ;;
  all) # T15 only
    for t in $TASKS; do [ -d "tests/acceptance/$t" ] || not_ready "$t"; done
    [ -f web/e2e/integration.spec.ts ] || not_ready integration
    static
    run_pytest tests/acceptance
    run_pytest tests/content
    run_e2e ;;
  live) # T16: spends real credits, so it must be asked for twice
    [ -d tests/live ] || not_ready live
    [ "${KOODU_SPEND_OK:-}" = "yes" ] || { echo "This spends Sarvam credits. Set KOODU_SPEND_OK=yes after the user agrees." >&2; exit 1; }
    unset $MODES $SECRETS ELDER_DIAL_PUBLIC # and keep the real KOODU_DATA: the spend ledger lives there
    uv run pytest tests/live -q -rs ;;
  *) echo "Unknown check: $1" >&2; exit 2 ;;
esac
echo "PASS: ${1:-all}"

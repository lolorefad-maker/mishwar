#!/usr/bin/env bash
# Seeds a throwaway database, starts the Node server on a spare port and runs the contract tests against it.
cd "$(dirname "$0")/.."
export DATA_DIR=$(mktemp -d) PORT=${PORT:-4790} AUTH_RATE_LIMIT=200 RATE_LIMIT=2000 AGENT_MODE=offline
if command -v cygpath >/dev/null; then DATA_DIR=$(cygpath -m "$DATA_DIR"); fi
node server/src/seed.js >/dev/null || exit 1
node server/src/server.js & PID=$!
trap 'kill $PID; wait $PID 2>/dev/null; rm -rf "$DATA_DIR"' EXIT
for i in $(seq 50); do curl -sf localhost:$PORT/health >/dev/null && break; sleep 0.2; done
BASE_URL=http://localhost:$PORT node --test contract/contract.test.mjs

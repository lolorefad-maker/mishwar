#!/usr/bin/env bash
# Starts the Java server on an empty demo database and runs the same black-box tests as the Node server.
# Build first:  cd native/server && gradle bootJar
# Set DB_URL, DB_USER and DB_PASSWORD (an EMPTY database) to run against a real MySQL instead of H2.
cd "$(dirname "$0")/.."
export DATA_DIR="$(mktemp -d)" PORT=4791 SEED_DEMO=true AUTH_RATE_LIMIT=200 RATE_LIMIT=2000 AGENT_MODE=offline
command -v cygpath >/dev/null && DATA_DIR="$(cygpath -m "$DATA_DIR")"
JAVA="${JAVA_HOME:+$JAVA_HOME/bin/}java"
"$JAVA" -Dfile.encoding=UTF-8 -jar native/server/build/libs/mishwar-server.jar > "$DATA_DIR/server.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; wait $PID 2>/dev/null; rm -rf "$DATA_DIR"' EXIT
for _ in $(seq 60); do grep -q "Demo data ready" "$DATA_DIR/server.log" && break; kill -0 $PID 2>/dev/null || break; sleep 1; done
BASE_URL=http://localhost:$PORT node --test contract/contract.test.mjs; CODE=$?
grep -aE "ERROR|Exception|Caused by|^\s+at jo\.mishwar" "$DATA_DIR/server.log" | head -40
exit $CODE

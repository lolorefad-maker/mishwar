#!/usr/bin/env bash
# Runs the Android screens against a fresh Java server with demo data, and saves pictures in android/screenshots.
# Needs JAVA_HOME (JDK 17), ANDROID_HOME, Gradle 8.14+ and a built server jar (native/server: gradle bootJar).
cd "$(dirname "$0")"
DATA="$(mktemp -d)"; command -v cygpath >/dev/null && DATA="$(cygpath -m "$DATA")"
export MISHWAR_API=http://localhost:4792
DATA_DIR="$DATA" PORT=4792 SEED_DEMO=true AUTH_RATE_LIMIT=200 RATE_LIMIT=5000 AGENT_MODE=offline "$JAVA_HOME/bin/java" -Xmx320m -Dfile.encoding=UTF-8 -jar ../server/build/libs/mishwar-server.jar > "$DATA/server.log" 2>&1 &
PID=$!
trap 'kill $PID 2>/dev/null; wait $PID 2>/dev/null; rm -rf "$DATA"' EXIT
for _ in $(seq 60); do grep -q "Demo data ready" "$DATA/server.log" && break; sleep 1; done
"${GRADLE:-gradle}" --console=plain -q testDebugUnitTest --rerun "$@"; CODE=$?
(python results.py || python3 results.py) 2>/dev/null
grep -aE "ERROR" "$DATA/server.log" | head
exit $CODE

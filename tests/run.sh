#!/usr/bin/env bash
# Runs the browser test suite headlessly and exits non-zero on any failure.
# No Node, no npm: a static server plus whichever Chrome is already installed.
#
#   ./tests/run.sh
#   CHROME=/path/to/chrome ./tests/run.sh
#   CHROME_FLAGS="--no-sandbox" ./tests/run.sh     # containers / CI
set -uo pipefail
set +m   # no job-control chatter when we reap the test server

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${PORT:-8771}"

# Find a Chromium-family browser: explicit CHROME wins, then macOS app bundles,
# then anything on PATH (which is what CI runners provide).
if [ -z "${CHROME:-}" ]; then
  for candidate in \
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge" \
    "/Applications/Chromium.app/Contents/MacOS/Chromium" \
    google-chrome-stable google-chrome chromium-browser chromium
  do
    if [ -x "$candidate" ]; then CHROME="$candidate"; break; fi
    if command -v "$candidate" >/dev/null 2>&1; then CHROME="$(command -v "$candidate")"; break; fi
  done
fi

if [ -z "${CHROME:-}" ] || [ ! -x "$CHROME" ]; then
  echo "No Chromium-family browser found." >&2
  echo "Set CHROME=/path/to/chrome and retry." >&2
  exit 127
fi

# bash 3.2 (macOS) needs the ${a[@]+...} guard to expand an empty array under -u.
EXTRA=()
if [ -n "${CHROME_FLAGS:-}" ]; then
  # shellcheck disable=SC2206  # deliberate word splitting of a flag string
  EXTRA=(${CHROME_FLAGS})
fi

# Cheap static pass first: catches broken imports in modules the browser
# suite never loads (notably src/main.js) without paying for a browser launch.
if ! python3 -I "$ROOT/tests/check-static.py"; then
  exit 1
fi

PROFILE="$(mktemp -d)"
python3 -m http.server "$PORT" --directory "$ROOT" --bind 127.0.0.1 >/dev/null 2>&1 &
SERVER=$!
cleanup() { kill "$SERVER" 2>/dev/null; wait "$SERVER" 2>/dev/null; rm -rf "$PROFILE"; }
trap cleanup EXIT

for _ in $(seq 1 100); do
  curl -sf -o /dev/null "http://127.0.0.1:$PORT/tests/" && break
  sleep 0.1
done

DOM="$("$CHROME" \
  --headless \
  --disable-gpu \
  --no-first-run \
  --no-default-browser-check \
  --disable-extensions \
  --autoplay-policy=no-user-gesture-required \
  --user-data-dir="$PROFILE" \
  --virtual-time-budget=20000 \
  ${EXTRA[@]+"${EXTRA[@]}"} \
  --dump-dom "http://127.0.0.1:$PORT/tests/" 2>/dev/null)"

REPORT="$(printf '%s' "$DOM" | python3 -I -c '
import html, re, sys
dom = sys.stdin.read()
m = re.search(r"<pre id=\"machine\">(.*?)</pre>", dom, re.S)
print(html.unescape(m.group(1)).strip() if m else "KIDBORED-RESULT total=0 passed=0 failed=1\nFAIL harness :: no result element in rendered DOM")
')"

echo "$REPORT"
echo

case "$REPORT" in
  *"failed=0"*) echo "PASS"; exit 0 ;;
  *)            echo "FAIL"; exit 1 ;;
esac

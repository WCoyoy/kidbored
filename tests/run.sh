#!/usr/bin/env bash
# Runs the browser test suite headlessly and exits non-zero on any failure.
# No Node, no npm: a static server plus whichever Chrome is already installed.
#
#   ./tests/run.sh
#   CHROME=/path/to/chrome ./tests/run.sh
#   CHROME_FLAGS="--no-sandbox" ./tests/run.sh     # containers / CI
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

# Cheap static pass first: catches broken imports in modules the browser
# suite never loads (notably src/main.js) without paying for a browser launch.
python3 -I "$ROOT/tests/check-static.py" || exit 1

python3 -I "$ROOT/tests/runner.py" "$@"
STATUS=$?

echo
[ "$STATUS" -eq 0 ] && echo "PASS" || echo "FAIL"
exit "$STATUS"

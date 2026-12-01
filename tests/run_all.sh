#!/bin/sh
# Runs every check: rule tests (Node) and the message validator (Python).
set -e
cd "$(dirname "$0")/.."
node tests/engine_test.js
python3 tools/validate_telemetry.py tests/examples/*.json
echo "All checks finished."

#!/usr/bin/env bash
# Start the FinTrac API on http://localhost:8000 (docs at /docs).
set -euo pipefail
cd "$(dirname "$0")/.."
exec python -m uvicorn backend.app.main:app --host "${HOST:-127.0.0.1}" --port "${PORT:-8000}" "$@"

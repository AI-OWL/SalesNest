#!/usr/bin/env bash
# Run API with the repo venv Python so torch + torchaudio match (fixes Silero VAD).
# If you use conda, `uvicorn` alone may use conda's torch and fail with "No module named torchaudio".

set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
PY="${REPO_ROOT}/venv/bin/python"
if [[ ! -x "$PY" ]]; then
  PY="${SCRIPT_DIR}/venv/bin/python"
fi
if [[ ! -x "$PY" ]]; then
  echo "No venv found. Create one at repo root: python3 -m venv venv && source venv/bin/activate && pip install -r backend/requirements.txt"
  exit 1
fi
cd "$SCRIPT_DIR"
exec "$PY" -m uvicorn main:app --reload --host 127.0.0.1 --port "${PORT:-8000}"

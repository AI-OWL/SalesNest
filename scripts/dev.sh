#!/usr/bin/env bash
# Boot API + frontend together (used by npm run dev)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
exec make dev

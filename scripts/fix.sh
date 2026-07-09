#!/usr/bin/env bash
# Auto-fix lint/format issues before commit or push.
#
# Usage:
#   npm run fix              # auto-fix backend + frontend
#   npm run prepush          # auto-fix, then run full verify (recommended before push)
#   ./scripts/fix.sh --verify
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

VERIFY=0
for arg in "$@"; do
  case "$arg" in
    --verify) VERIFY=1 ;;
    -h|--help)
      echo "Usage: $0 [--verify]"
      echo "  default: auto-fix backend (black, isort) + frontend (eslint --fix)"
      echo "  --verify: run ./scripts/verify.sh after fixing"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

step() {
  echo ""
  echo "==> $1"
}

api_python() {
  if command -v uv >/dev/null 2>&1; then
    uv run "$@"
  elif [ -f "$ROOT/apps/api/venv/bin/activate" ]; then
    # shellcheck disable=SC1091
    . "$ROOT/apps/api/venv/bin/activate"
    "$@"
  else
    echo "No Python env found. Run: make -C apps/api install" >&2
    exit 1
  fi
}

step "Backend format (black + isort)"
(
  cd apps/api
  api_python black .
  api_python isort .
)

step "Frontend lint auto-fix (eslint --fix)"
(cd frontend && npm run lint:fix)

echo ""
echo "✓ Auto-fix complete."

if [ "$VERIFY" -eq 1 ]; then
  echo ""
  echo "Running verify…"
  exec "$ROOT/scripts/verify.sh"
fi

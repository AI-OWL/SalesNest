#!/usr/bin/env bash
# Auto-fix lint/format issues, then verify what CI cares about.
#
# Usage:
#   npm run fix              # format + eslint fix + frontend build + backend checks
#   npm run fix -- --quick   # format + eslint only (no build/tests)
#   npm run fix -- --full    # also docker images + terraform (slow)
#   npm run prepush          # same as npm run fix (recommended before push)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

QUICK=0
FULL=0
for arg in "$@"; do
  case "$arg" in
    --quick) QUICK=1 ;;
    --full) FULL=1 ;;
    --verify)
      # backwards compatible: verify is now the default
      ;;
    -h|--help)
      echo "Usage: $0 [--quick] [--full]"
      echo "  default: auto-fix, then frontend build + backend format/tests"
      echo "  --quick: auto-fix only (black, isort, eslint --fix)"
      echo "  --full:  also docker image builds + terraform validate"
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

if [ "$QUICK" -eq 1 ]; then
  echo "Skipping verify (--quick). Run without --quick before pushing."
  exit 0
fi

echo ""
echo "Running verify (catches CI frontend-build / docker-frontend failures)…"
if [ "$FULL" -eq 1 ]; then
  exec "$ROOT/scripts/verify.sh" --full
fi
exec "$ROOT/scripts/verify.sh"

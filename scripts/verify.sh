#!/usr/bin/env bash
# Run local checks (mirrors .github/workflows/pr-checks.yml core jobs).
#
# Usage:
#   npm run verify          # lint + build + backend tests
#   make verify             # same
#   ./scripts/verify.sh --full   # also docker + terraform (slow)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

FULL=0
for arg in "$@"; do
  case "$arg" in
    --full) FULL=1 ;;
    -h|--help)
      echo "Usage: $0 [--full]"
      echo "  default: frontend lint/build, backend format check + pytest"
      echo "  --full:  also docker image builds + terraform validate"
      exit 0
      ;;
    *)
      echo "Unknown option: $arg" >&2
      exit 1
      ;;
  esac
done

export NEXT_PUBLIC_API_URL="${NEXT_PUBLIC_API_URL:-https://api.example.com}"
export NEXT_PUBLIC_WS_URL="${NEXT_PUBLIC_WS_URL:-wss://api.example.com}"
export NEXT_PUBLIC_SUPABASE_URL="${NEXT_PUBLIC_SUPABASE_URL:-https://placeholder.supabase.co}"
export NEXT_PUBLIC_SUPABASE_ANON_KEY="${NEXT_PUBLIC_SUPABASE_ANON_KEY:-placeholder}"
export NEXT_PUBLIC_SITE_URL="${NEXT_PUBLIC_SITE_URL:-https://app.example.com}"
export NEXT_PUBLIC_APP_URL="${NEXT_PUBLIC_APP_URL:-https://app.example.com}"

export DATABASE_URL="${DATABASE_URL:-postgresql://u:p@localhost/d}"
export SUPABASE_URL="${SUPABASE_URL:-https://x.supabase.co}"
export SUPABASE_ANON_KEY="${SUPABASE_ANON_KEY:-x}"
export OPENAI_API_KEY="${OPENAI_API_KEY:-x}"
export PYTHONPATH="${PYTHONPATH:-$ROOT/apps/training-hub:$ROOT/apps/api}"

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

step "Frontend lint"
(cd frontend && npm run lint)

step "Frontend build"
(cd frontend && npm run build)

step "Backend format (black + isort)"
(
  cd apps/api
  api_python black --check .
  api_python isort --check-only .
)

step "Backend tests (pytest)"
(
  cd apps/api
  api_python pytest
)

step "Backend import smoke test"
(
  cd apps/api
  api_python python -c "from app.config import settings; print('config OK')"
  api_python python -c "from main import app; print('app OK')"
)

if [ "$FULL" -eq 1 ]; then
  step "Docker backend image"
  docker build --provenance=false --sbom=false -f apps/api/Dockerfile -t salesnest-backend:verify .

  step "Docker frontend image"
  docker build --provenance=false --sbom=false -t salesnest-frontend:verify ./frontend \
    --build-arg NEXT_PUBLIC_API_URL="$NEXT_PUBLIC_API_URL" \
    --build-arg NEXT_PUBLIC_WS_URL="$NEXT_PUBLIC_WS_URL" \
    --build-arg NEXT_PUBLIC_SUPABASE_URL="$NEXT_PUBLIC_SUPABASE_URL" \
    --build-arg NEXT_PUBLIC_SUPABASE_ANON_KEY="$NEXT_PUBLIC_SUPABASE_ANON_KEY" \
    --build-arg NEXT_PUBLIC_SITE_URL="$NEXT_PUBLIC_SITE_URL" \
    --build-arg NEXT_PUBLIC_APP_URL="$NEXT_PUBLIC_APP_URL"

  if command -v terraform >/dev/null 2>&1; then
    step "Terraform validate (bootstrap)"
    (
      cd infrastructure/bootstrap
      terraform init -backend=false
      terraform validate
    )
    step "Terraform validate (network)"
    (
      cd infrastructure/awsdev/us-east-2/network
      terraform init -backend=false
      terraform validate
    )
    step "Terraform validate (security-groups)"
    (
      cd infrastructure/awsdev/us-east-2/common/security-groups
      terraform init -backend=false
      terraform validate
    )
  else
    echo "terraform not installed — skipping terraform validate"
  fi
fi

echo ""
echo "✓ All checks passed."

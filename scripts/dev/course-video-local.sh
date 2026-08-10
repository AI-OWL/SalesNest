#!/usr/bin/env bash
# Local course-video helpers.
#   ./scripts/dev/course-video-local.sh env      # print effective overrides
#   ./scripts/dev/course-video-local.sh test     # unit tests
#   ./scripts/dev/course-video-local.sh migrate  # apply jobs table
#   ./scripts/dev/course-video-local.sh kokoro   # start local Kokoro Docker
#   ./scripts/dev/course-video-local.sh smoke [module_uuid]
#   ./scripts/dev/course-video-local.sh api      # uvicorn with local overrides
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
API="$ROOT/apps/api"
LOCAL_ENV="$API/.env.course-video.local"

load_local() {
  if [ ! -f "$LOCAL_ENV" ]; then
    echo "Missing $LOCAL_ENV" >&2
    exit 1
  fi
  set -a
  # shellcheck disable=SC1090
  source "$LOCAL_ENV"
  set +a
  # Force empty AWS routing even if .env reloads later via pydantic
  export COURSE_VIDEO_SQS_QUEUE_URL=""
  export COURSE_VIDEO_S3_BUCKET=""
  export COURSE_VIDEO_CLOUDFRONT_DOMAIN=""
  export COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID=""
  export COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN=""
  export COURSE_VIDEO_AUTO_ENQUEUE="${COURSE_VIDEO_AUTO_ENQUEUE:-false}"
  export COURSE_VIDEO_CAPTION_BACKEND="${COURSE_VIDEO_CAPTION_BACKEND:-heuristic}"
  export COURSE_VIDEO_ENABLED=true
}

cmd="${1:-}"
shift || true

case "$cmd" in
  env)
    load_local
    echo "COURSE_VIDEO_SQS_QUEUE_URL='${COURSE_VIDEO_SQS_QUEUE_URL}'"
    echo "COURSE_VIDEO_S3_BUCKET='${COURSE_VIDEO_S3_BUCKET}'"
    echo "COURSE_VIDEO_KOKORO_URL='${COURSE_VIDEO_KOKORO_URL}'"
    echo "COURSE_VIDEO_CAPTION_BACKEND='${COURSE_VIDEO_CAPTION_BACKEND}'"
    echo "COURSE_VIDEO_RENDER_MODE='${COURSE_VIDEO_RENDER_MODE}'"
    echo "COURSE_VIDEO_AUTO_ENQUEUE='${COURSE_VIDEO_AUTO_ENQUEUE}'"
    ;;
  test)
    load_local
    cd "$API"
    python -m pytest tests/features/course_video -q --tb=short
    ;;
  migrate)
    load_local
    cd "$API"
    DBURL="$(
      python - <<'PY'
from pathlib import Path
for line in Path(".env").read_text(encoding="utf-8").splitlines():
    s = line.strip()
    if not s or s.startswith("#") or "=" not in s:
        continue
    k, _, v = s.partition("=")
    if k.strip() in ("DIRECT_URL", "DATABASE_URL"):
        v = v.strip().strip("'").strip('"')
        if v:
            print(v)
            break
PY
    )"
    if [ -z "$DBURL" ]; then
      echo "DIRECT_URL / DATABASE_URL not set in apps/api/.env" >&2
      exit 1
    fi
    psql "$DBURL" -v ON_ERROR_STOP=1 -f "$API/migrations/course_video_jobs.sql"
    echo "Migration applied."
    ;;
  kokoro)
    if docker ps --format '{{.Names}}' | grep -qx kokoro-tts; then
      echo "kokoro-tts already running"
      docker ps --filter name=kokoro-tts
    else
      docker rm -f kokoro-tts 2>/dev/null || true
      docker run -d -p 8880:8880 --name kokoro-tts --restart unless-stopped \
        ghcr.io/remsky/kokoro-fastapi-cpu:latest
      echo "Waiting for health…"
      for i in $(seq 1 60); do
        if curl -sf http://127.0.0.1:8880/health >/dev/null; then
          echo "Kokoro healthy at http://127.0.0.1:8880"
          exit 0
        fi
        sleep 5
      done
      echo "Kokoro still starting — check: docker logs kokoro-tts" >&2
      exit 1
    fi
    ;;
  smoke)
    load_local
    # If local Kokoro is up, use it
    if curl -sf http://127.0.0.1:8880/health >/dev/null 2>&1; then
      export COURSE_VIDEO_KOKORO_URL="http://127.0.0.1:8880"
      echo "Using local Kokoro at $COURSE_VIDEO_KOKORO_URL"
    else
      export COURSE_VIDEO_KOKORO_URL=""
      echo "No local Kokoro — using silent WAV placeholders (ok for pipeline smoke)"
    fi
    cd "$API"
    python scripts/smoke_course_video_local.py "$@"
    ;;
  api)
    load_local
    if curl -sf http://127.0.0.1:8880/health >/dev/null 2>&1; then
      export COURSE_VIDEO_KOKORO_URL="http://127.0.0.1:8880"
    fi
    cd "$API"
    exec uvicorn main:app --reload --host 0.0.0.0 --port 8000
    ;;
  *)
    echo "Usage: $0 {env|test|migrate|kokoro|smoke|api} [args]" >&2
    exit 1
    ;;
esac

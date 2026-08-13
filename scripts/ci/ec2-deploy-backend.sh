#!/usr/bin/env bash
# Runs on the backend EC2 host via SSM. Expects deploy env vars to be exported first.
set -euo pipefail

: "${REGION:?REGION is required}"
: "${IMAGE:?IMAGE is required}"

CONTAINER_NAME="${CONTAINER_NAME:-backend}"
PORT="${PORT:-8000}"
RUNTIME_ENV="/opt/salesnest/backend.runtime.env"

echo "[deploy] start $(date -u +%Y-%m-%dT%H:%M:%SZ)"

mkdir -p /opt/salesnest
umask 077
cat >"$RUNTIME_ENV" <<EOF
DEBUG=${DEBUG:-False}
FRONTEND_URL=${FRONTEND_URL:-}
AWS_REGION=${AWS_REGION:-${REGION:-us-east-2}}
DB_MODE=${DB_MODE:-}
SUPABASE_URL=${SUPABASE_URL:-}
SUPABASE_ANON_KEY=${SUPABASE_ANON_KEY:-}
SUPABASE_SERVICE_ROLE_KEY=${SUPABASE_SERVICE_ROLE_KEY:-}
SUPABASE_JWT_SECRET=${SUPABASE_JWT_SECRET:-}
DIRECT_URL=${DIRECT_URL:-}
OPENAI_API_KEY=${OPENAI_API_KEY:-}
GEMINI_API_KEY=${GEMINI_API_KEY:-}
PERPLEXITY_API_KEY=${PERPLEXITY_API_KEY:-}
SERPER_API_KEY=${SERPER_API_KEY:-}
ZENSERP_API_KEY=${ZENSERP_API_KEY:-}
BRAVE_API_KEY=${BRAVE_API_KEY:-}
CREDENTIALS_ENCRYPTION_KEY=${CREDENTIALS_ENCRYPTION_KEY:-}
HUBSPOT_CLIENT_ID=${HUBSPOT_CLIENT_ID:-}
HUBSPOT_CLIENT_SECRET=${HUBSPOT_CLIENT_SECRET:-}
SALESFORCE_CLIENT_ID=${SALESFORCE_CLIENT_ID:-}
SALESFORCE_CLIENT_SECRET=${SALESFORCE_CLIENT_SECRET:-}
CACHE_MODE=${CACHE_MODE:-}
RESEARCH_CACHE_TTL_HOURS=${RESEARCH_CACHE_TTL_HOURS:-}
RESEND_API_KEY=${RESEND_API_KEY:-}
EMAIL_FROM=${EMAIL_FROM:-}
LIVEKIT_URL=${LIVEKIT_URL:-}
LIVEKIT_API_KEY=${LIVEKIT_API_KEY:-}
LIVEKIT_API_SECRET=${LIVEKIT_API_SECRET:-}
LIVEKIT_AGENT_NAME=${LIVEKIT_AGENT_NAME:-}
VOICE_AGENT_INTERNAL_SECRET=${VOICE_AGENT_INTERNAL_SECRET:-}
DEEPGRAM_API_KEY=${DEEPGRAM_API_KEY:-}
COURSE_VIDEO_KOKORO_URL=${COURSE_VIDEO_KOKORO_URL:-}
COURSE_VIDEO_KOKORO_VOICE=${COURSE_VIDEO_KOKORO_VOICE:-af_heart}
COURSE_VIDEO_ENABLED=${COURSE_VIDEO_ENABLED:-true}
COURSE_VIDEO_AUTO_ENQUEUE=${COURSE_VIDEO_AUTO_ENQUEUE:-true}
COURSE_VIDEO_S3_BUCKET=${COURSE_VIDEO_S3_BUCKET:-salesnest-dev-course-video-528757816162}
COURSE_VIDEO_SQS_QUEUE_URL=${COURSE_VIDEO_SQS_QUEUE_URL:-https://sqs.us-east-2.amazonaws.com/528757816162/salesnest-dev-course-video-jobs}
# CloudFront is optional and unused for playback (S3 + same-origin /media).
COURSE_VIDEO_CLOUDFRONT_DOMAIN=${COURSE_VIDEO_CLOUDFRONT_DOMAIN:-}
COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID=${COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID:-}
COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN=${COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN:-}
EOF
chmod 600 "$RUNTIME_ENV"

_disk() {
  echo "[deploy] disk $(date -u +%H:%M:%SZ)"
  df -h / || true
  docker system df 2>/dev/null || true
}

_free_docker() {
  echo "[deploy] pruning unused Docker data"
  docker container prune -f >/dev/null 2>&1 || true
  docker image prune -af >/dev/null 2>&1 || true
  docker builder prune -af >/dev/null 2>&1 || true
  docker volume prune -f >/dev/null 2>&1 || true
}

echo "[deploy] ecr login"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$(echo "$IMAGE" | cut -d/ -f1)"

_disk
# Pull needs several GB (torch layers). Free space BEFORE pull, not after.
# If the root disk is already tight, stop the running API so its image can be deleted.
avail_kb=$(df -Pk / | awk 'NR==2 { print $4 }')
if [ "${avail_kb:-0}" -lt 8000000 ]; then
  echo "[deploy] low disk (${avail_kb}K free) — stopping $CONTAINER_NAME to reclaim the old image"
  docker update --restart=no "$CONTAINER_NAME" 2>/dev/null || true
  docker stop -t 15 "$CONTAINER_NAME" 2>/dev/null || true
  docker rm -f "$CONTAINER_NAME" 2>/dev/null || true
fi
_free_docker
_disk

echo "[deploy] pull $IMAGE"
docker pull "$IMAGE"

echo "[deploy] stop old container (if still running)"
docker update --restart=no "$CONTAINER_NAME" 2>/dev/null || true
docker stop -t 10 "$CONTAINER_NAME" 2>/dev/null || true
docker rm -f "$CONTAINER_NAME" 2>/dev/null || true

echo "[deploy] start container"
env_files=(--env-file "$RUNTIME_ENV")
if [ -f /opt/salesnest/backend.env ]; then
  env_files=(--env-file /opt/salesnest/backend.env "${env_files[@]}")
fi

docker run -d --name "$CONTAINER_NAME" --restart unless-stopped -p "$PORT:$PORT" \
  "${env_files[@]}" \
  "$IMAGE"

_free_docker
_disk
echo "[deploy] done"
docker ps --filter "name=$CONTAINER_NAME"

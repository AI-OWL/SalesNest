#!/usr/bin/env bash
# Runs on the course-video worker EC2 host via SSM.
set -euo pipefail

: "${REGION:?REGION is required}"
: "${IMAGE:?IMAGE is required}"

CONTAINER_NAME="${CONTAINER_NAME:-course-video-worker}"
ENV_FILE="/opt/salesnest/course-video-worker.env"

echo "[deploy-worker] start $(date -u +%Y-%m-%dT%H:%M:%SZ)"
echo "[deploy-worker] image=$IMAGE"

mkdir -p /opt/salesnest
if [ ! -f "$ENV_FILE" ]; then
  touch "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  echo "[deploy-worker] WARNING: $ENV_FILE was missing — created empty. Fill env_snippet before expecting renders."
fi

echo "[deploy-worker] ecr login"
aws ecr get-login-password --region "$REGION" | docker login --username AWS --password-stdin "$(echo "$IMAGE" | cut -d/ -f1)"

echo "[deploy-worker] disk before"
df -h / || true
docker system df 2>/dev/null || true
docker update --restart=no "$CONTAINER_NAME" 2>/dev/null || true
docker stop -t 20 "$CONTAINER_NAME" 2>/dev/null || true
docker rm -f "$CONTAINER_NAME" 2>/dev/null || true
docker image prune -af >/dev/null 2>&1 || true
docker builder prune -af >/dev/null 2>&1 || true

echo "[deploy-worker] pull $IMAGE"
docker pull "$IMAGE"

echo "[deploy-worker] replace container"

docker run -d --name "$CONTAINER_NAME" --restart unless-stopped \
  --env-file "$ENV_FILE" \
  "$IMAGE" \
  python course_video_worker.py

echo "[deploy-worker] verifying import inside container"
if ! docker exec "$CONTAINER_NAME" python -c "from app.features.course_video.worker import main; print('import-ok')"; then
  echo "[deploy-worker] import failed — dumping logs"
  docker logs --tail 80 "$CONTAINER_NAME" || true
  exit 1
fi

echo "[deploy-worker] done"
docker ps --filter "name=$CONTAINER_NAME"
docker logs --tail 20 "$CONTAINER_NAME" || true

#!/usr/bin/env bash
# Example: run backend on EC2 with the same env as local (required for voice + DB).
# 1) Create /opt/salesnest/backend.env from backend/.env.example (fill all keys).
# 2) docker pull <your-ecr-image>
# 3) bash ec2-backend-run.example.sh

set -euo pipefail
IMAGE="${IMAGE:?set ECR image URI}"
ENV_FILE="${ENV_FILE:-/opt/salesnest/backend.env}"
PORT="${PORT:-8000}"

docker stop backend 2>/dev/null || true
docker rm backend 2>/dev/null || true
exec docker run -d --name backend --restart unless-stopped \
  -p "${PORT}:${PORT}" \
  --env-file "$ENV_FILE" \
  "$IMAGE"

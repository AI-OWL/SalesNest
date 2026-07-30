#!/usr/bin/env bash
# Deploy salesnest-voice-agent container to one or more EC2 instances via SSM.
#
# Required env:
#   AWS_REGION, IMAGE
#   VOICE_AGENT_INSTANCE_ID  and/or  VOICE_AGENT_INSTANCE_IDS (comma-separated)
#   LIVEKIT_URL, LIVEKIT_API_KEY, LIVEKIT_API_SECRET
#   VOICE_AGENT_INTERNAL_SECRET, OPENAI_API_KEY, DEEPGRAM_API_KEY
#   SALESNEST_API_URL (private backend URL)
#
# Optional:
#   LIVEKIT_AGENT_NAME (default salesnest-voice)
#   VOICE_AGENT_LOAD_THRESHOLD (default inf)
#   VOICE_AGENT_NUM_IDLE_PROCESSES (default 4)
#   VOICE_AGENT_INIT_TIMEOUT_SEC (default 30)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
AWS_REGION="${AWS_REGION:?}"
IMAGE="${IMAGE:?}"

IDS_RAW="${VOICE_AGENT_INSTANCE_IDS:-${VOICE_AGENT_INSTANCE_ID:-}}"
if [ -z "$IDS_RAW" ]; then
  echo "Set VOICE_AGENT_INSTANCE_IDS (comma-separated) or VOICE_AGENT_INSTANCE_ID" >&2
  exit 1
fi

# shellcheck disable=SC2206
INSTANCE_IDS=(${IDS_RAW//,/ })

LIVEKIT_URL="${LIVEKIT_URL:?}"
LIVEKIT_API_KEY="${LIVEKIT_API_KEY:?}"
LIVEKIT_API_SECRET="${LIVEKIT_API_SECRET:?}"
LIVEKIT_AGENT_NAME="${LIVEKIT_AGENT_NAME:-salesnest-voice}"
VOICE_AGENT_INTERNAL_SECRET="${VOICE_AGENT_INTERNAL_SECRET:?}"
OPENAI_API_KEY="${OPENAI_API_KEY:?}"
DEEPGRAM_API_KEY="${DEEPGRAM_API_KEY:?}"
SALESNEST_API_URL="${SALESNEST_API_URL:?}"
VOICE_AGENT_LOAD_THRESHOLD="${VOICE_AGENT_LOAD_THRESHOLD:-inf}"
VOICE_AGENT_NUM_IDLE_PROCESSES="${VOICE_AGENT_NUM_IDLE_PROCESSES:-4}"
VOICE_AGENT_INIT_TIMEOUT_SEC="${VOICE_AGENT_INIT_TIMEOUT_SEC:-30}"
CONTAINER_NAME="${CONTAINER_NAME:-salesnest-voice-agent}"

echo "Deploying voice-agent image=$IMAGE to ${#INSTANCE_IDS[@]} instance(s): ${INSTANCE_IDS[*]}"

REMOTE_SCRIPT=$(cat <<EOF
set -ex
echo "[deploy-voice] start \$(date -u +%Y-%m-%dT%H:%M:%SZ) host=\$(hostname)"
export REGION=${AWS_REGION}
export IMAGE=${IMAGE}
export CONTAINER_NAME=${CONTAINER_NAME}
mkdir -p /opt/salesnest
umask 077
{
  echo LIVEKIT_URL=${LIVEKIT_URL}
  echo LIVEKIT_API_KEY=${LIVEKIT_API_KEY}
  echo LIVEKIT_API_SECRET=${LIVEKIT_API_SECRET}
  echo LIVEKIT_AGENT_NAME=${LIVEKIT_AGENT_NAME}
  echo VOICE_AGENT_INTERNAL_SECRET=${VOICE_AGENT_INTERNAL_SECRET}
  echo OPENAI_API_KEY=${OPENAI_API_KEY}
  echo DEEPGRAM_API_KEY=${DEEPGRAM_API_KEY}
  echo SALESNEST_API_URL=${SALESNEST_API_URL}
  echo VOICE_AGENT_LOAD_THRESHOLD=${VOICE_AGENT_LOAD_THRESHOLD}
  echo VOICE_AGENT_NUM_IDLE_PROCESSES=${VOICE_AGENT_NUM_IDLE_PROCESSES}
  echo VOICE_AGENT_INIT_TIMEOUT_SEC=${VOICE_AGENT_INIT_TIMEOUT_SEC}
} > /opt/salesnest/voice-agent.env
chmod 600 /opt/salesnest/voice-agent.env
aws ecr get-login-password --region \$REGION | docker login --username AWS --password-stdin \$(echo \$IMAGE | cut -d/ -f1)
docker pull \$IMAGE
docker stop -t 30 \$CONTAINER_NAME 2>/dev/null || true
docker rm -f \$CONTAINER_NAME 2>/dev/null || true
docker run -d --name \$CONTAINER_NAME --restart unless-stopped --env-file /opt/salesnest/voice-agent.env \$IMAGE
echo "[deploy-voice] done"
docker ps --filter name=\$CONTAINER_NAME
EOF
)

PARAMS_FILE="$(mktemp)"
python3 -c 'import json,sys; print(json.dumps({"commands":[sys.stdin.read()]}))' <<<"$REMOTE_SCRIPT" >"$PARAMS_FILE"

FAIL=0
for INSTANCE_ID in "${INSTANCE_IDS[@]}"; do
  INSTANCE_ID="$(echo "$INSTANCE_ID" | tr -d '[:space:]')"
  [ -n "$INSTANCE_ID" ] || continue
  echo "=== SSM deploy → $INSTANCE_ID ==="
  CMD_ID=$(aws ssm send-command \
    --region "$AWS_REGION" \
    --instance-ids "$INSTANCE_ID" \
    --document-name "AWS-RunShellScript" \
    --parameters "file://${PARAMS_FILE}" \
    --timeout-seconds 2400 \
    --comment "GitHub Actions deploy voice-agent" \
    --query 'Command.CommandId' \
    --output text)
  echo "SSM CommandId=$CMD_ID"
  if ! bash "$ROOT/scripts/ci/ssm-wait-command.sh" "$CMD_ID" "$INSTANCE_ID" "$AWS_REGION" 2280 10 "Voice agent SSM deploy ($INSTANCE_ID)"; then
    echo "FAILED on $INSTANCE_ID" >&2
    FAIL=1
  fi
done

rm -f "$PARAMS_FILE"
exit "$FAIL"

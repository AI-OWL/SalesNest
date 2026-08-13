#!/usr/bin/env bash
# GitHub Actions helper: deploy course-video worker on EC2 via SSM.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REGION="${AWS_REGION:-us-east-2}"
IMAGE="${DEPLOY_IMAGE:?DEPLOY_IMAGE is required}"
SSM_TIMEOUT_SECONDS="${SSM_TIMEOUT_SECONDS:-2400}"
WAIT_SECONDS="${SSM_WAIT_SECONDS:-2280}"

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required"
  exit 1
fi

INSTANCE_ID="${COURSE_VIDEO_WORKER_INSTANCE_ID:-}"
if [ -z "$INSTANCE_ID" ]; then
  INSTANCE_ID=$(aws ec2 describe-instances \
    --region "$REGION" \
    --filters \
      "Name=tag:Name,Values=salesnest-course-video-worker" \
      "Name=instance-state-name,Values=running" \
    --query 'Reservations[0].Instances[0].InstanceId' \
    --output text 2>/dev/null || true)
fi
if [ -z "$INSTANCE_ID" ] || [ "$INSTANCE_ID" = "None" ]; then
  echo "::error::No running course-video worker EC2. Set secret COURSE_VIDEO_WORKER_INSTANCE_ID or tag Name=salesnest-course-video-worker."
  exit 1
fi

echo "Worker instance $INSTANCE_ID"
ssm_info=$(aws ssm describe-instance-information \
  --region "$REGION" \
  --filters "Key=InstanceIds,Values=$INSTANCE_ID" \
  --output json 2>/dev/null || echo '{}')
ping_status=$(echo "$ssm_info" | jq -r '.InstanceInformationList[0].PingStatus // "Unknown"')
if [ "$ping_status" != "Online" ]; then
  echo "::error::Worker EC2 SSM agent is not Online (PingStatus=$ping_status)."
  exit 1
fi

script_b64=$(base64 -w0 "$ROOT/scripts/ci/ec2-deploy-course-video-worker.sh")

parameters_json=$(jq -n \
  --arg script_b64 "$script_b64" \
  --arg region "$REGION" \
  --arg image "$IMAGE" \
  '{
    commands: [
      "set -euo pipefail",
      ("export REGION=" + ($region|@sh)),
      ("export IMAGE=" + ($image|@sh)),
      "export CONTAINER_NAME=course-video-worker",
      ("echo " + ($script_b64|@sh) + " | base64 -d > /tmp/salesnest-deploy-course-video-worker.sh"),
      "chmod +x /tmp/salesnest-deploy-course-video-worker.sh",
      "bash /tmp/salesnest-deploy-course-video-worker.sh",
      "rm -f /tmp/salesnest-deploy-course-video-worker.sh"
    ]
  }')

cmd_id=$(aws ssm send-command \
  --region "$REGION" \
  --instance-ids "$INSTANCE_ID" \
  --document-name "AWS-RunShellScript" \
  --timeout-seconds "$SSM_TIMEOUT_SECONDS" \
  --comment "GitHub Actions deploy course-video-worker" \
  --parameters "$parameters_json" \
  --query 'Command.CommandId' \
  --output text)

echo "SSM CommandId=$cmd_id (waiting up to ${WAIT_SECONDS}s)…"
bash "$ROOT/scripts/ci/ssm-wait-command.sh" \
  "$cmd_id" \
  "$INSTANCE_ID" \
  "$REGION" \
  "$WAIT_SECONDS" \
  10 \
  "Course-video worker SSM deploy"

#!/usr/bin/env bash
# Deploy course-video SQS worker to the ASG-managed EC2 instance(s) via SSM.
# Targets by ASG name (tag aws:autoscaling:groupName) — no hardcoded instance ID.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REGION="${AWS_REGION:-us-east-2}"
IMAGE="${DEPLOY_IMAGE:?DEPLOY_IMAGE is required (…:course-video-worker)}"
SSM_TIMEOUT_SECONDS="${SSM_TIMEOUT_SECONDS:-2400}"
WAIT_SECONDS="${SSM_WAIT_SECONDS:-2280}"
CONTAINER_NAME="course-video-worker"

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required"
  exit 1
fi

# --- Resolve ASG (salesnest-*-course-video-worker-*) ---------------------------
resolve_asg_name() {
  local name
  name=$(aws autoscaling describe-auto-scaling-groups \
    --region "$REGION" \
    --query "AutoScalingGroups[?contains(AutoScalingGroupName, \`course-video-worker\`)].AutoScalingGroupName | [0]" \
    --output text 2>/dev/null || echo "")
  if [[ -n "$name" && "$name" != "None" && "$name" != "null" ]]; then
    echo "$name"
    return 0
  fi
  # Fallback: instance Name tag from Terraform (propagate_at_launch)
  local instance_id
  instance_id=$(aws ec2 describe-instances \
    --region "$REGION" \
    --filters \
      "Name=tag:Name,Values=salesnest-course-video-worker" \
      "Name=instance-state-name,Values=running,pending" \
    --query 'Reservations[0].Instances[0].InstanceId' \
    --output text 2>/dev/null || echo "")
  if [[ -z "$instance_id" || "$instance_id" == "None" || "$instance_id" == "null" ]]; then
    return 1
  fi
  name=$(aws ec2 describe-tags \
    --region "$REGION" \
    --filters "Name=resource-id,Values=$instance_id" "Name=key,Values=aws:autoscaling:groupName" \
    --query 'Tags[0].Value' \
    --output text 2>/dev/null || echo "")
  if [[ -n "$name" && "$name" != "None" && "$name" != "null" ]]; then
    echo "$name"
    return 0
  fi
  return 1
}

ASG_NAME="${COURSE_VIDEO_WORKER_ASG_NAME:-}"
if [[ -z "$ASG_NAME" || "$ASG_NAME" == "None" ]]; then
  ASG_NAME=$(resolve_asg_name || true)
fi
if [[ -z "$ASG_NAME" || "$ASG_NAME" == "None" ]]; then
  echo "::error::Could not resolve course-video-worker ASG (looked for name containing 'course-video-worker' or Name=salesnest-course-video-worker)."
  echo "::error::Confirm terraform apply with enable_worker_ec2=true and that instances are InService."
  exit 1
fi
echo "Resolved course-video-worker ASG: $ASG_NAME"

# Prefer floating :course-video-worker tag (user requirement); allow full URI override.
if [[ "$IMAGE" != *":course-video-worker"* ]]; then
  echo "::warning::DEPLOY_IMAGE=$IMAGE does not look like a :course-video-worker tag"
fi

# Build remote commands with jq so secrets with quotes/spaces stay safe.
parameters_json=$(jq -n \
  --arg region "$REGION" \
  --arg image "$IMAGE" \
  --arg container "$CONTAINER_NAME" \
  --arg db_mode "${DB_MODE:-}" \
  --arg supabase_url "${SUPABASE_URL:-}" \
  --arg supabase_service_role_key "${SUPABASE_SERVICE_ROLE_KEY:-}" \
  --arg supabase_jwt_secret "${SUPABASE_JWT_SECRET:-}" \
  --arg direct_url "${DIRECT_URL:-}" \
  --arg openai_api_key "${OPENAI_API_KEY:-}" \
  --arg credentials_encryption_key "${CREDENTIALS_ENCRYPTION_KEY:-}" \
  --arg cv_s3 "${COURSE_VIDEO_S3_BUCKET:-salesnest-dev-course-video-528757816162}" \
  --arg cv_sqs "${COURSE_VIDEO_SQS_QUEUE_URL:-https://sqs.us-east-2.amazonaws.com/528757816162/salesnest-dev-course-video-jobs}" \
  --arg cv_vis "${COURSE_VIDEO_VISIBILITY_TIMEOUT_SECONDS:-900}" \
  --arg cv_auto "${COURSE_VIDEO_AUTO_ENQUEUE:-true}" \
  --arg cv_enabled "${COURSE_VIDEO_ENABLED:-true}" \
  --arg cv_render "${COURSE_VIDEO_RENDER_MODE:-auto}" \
  --arg cv_script "${COURSE_VIDEO_SCRIPT_MODE:-teaching_script}" \
  --arg cv_say "${COURSE_VIDEO_SAY_RATE:-145}" \
  --arg cv_caption "${COURSE_VIDEO_CAPTION_BACKEND:-whisperx}" \
  --arg cv_wx_model "${COURSE_VIDEO_WHISPERX_MODEL:-base}" \
  --arg cv_wx_device "${COURSE_VIDEO_WHISPERX_DEVICE:-cpu}" \
  --arg cv_wx_compute "${COURSE_VIDEO_WHISPERX_COMPUTE_TYPE:-int8}" \
  --arg cv_kokoro_url "${COURSE_VIDEO_KOKORO_URL:-}" \
  --arg cv_kokoro_voice "${COURSE_VIDEO_KOKORO_VOICE:-af_heart}" \
  --arg cv_kokoro_timeout "${COURSE_VIDEO_KOKORO_TIMEOUT_SECONDS:-120}" \
  '{
    commands: [
      "set -euo pipefail",
      "echo [deploy-course-video-worker] start $(date -u +%Y-%m-%dT%H:%M:%SZ)",
      ("export REGION=" + ($region|@sh)),
      ("export IMAGE=" + ($image|@sh)),
      ("export CONTAINER_NAME=" + ($container|@sh)),
      "mkdir -p /opt/salesnest",
      ("umask 077; cat > /opt/salesnest/course-video-worker.env <<\"SNENV\"\n"
        + "AWS_REGION=" + $region + "\n"
        + "DB_MODE=" + $db_mode + "\n"
        + "SUPABASE_URL=" + $supabase_url + "\n"
        + "SUPABASE_SERVICE_ROLE_KEY=" + $supabase_service_role_key + "\n"
        + "SUPABASE_JWT_SECRET=" + $supabase_jwt_secret + "\n"
        + "DIRECT_URL=" + $direct_url + "\n"
        + "OPENAI_API_KEY=" + $openai_api_key + "\n"
        + "CREDENTIALS_ENCRYPTION_KEY=" + $credentials_encryption_key + "\n"
        + "COURSE_VIDEO_S3_BUCKET=" + $cv_s3 + "\n"
        + "COURSE_VIDEO_SQS_QUEUE_URL=" + $cv_sqs + "\n"
        + "COURSE_VIDEO_VISIBILITY_TIMEOUT_SECONDS=" + $cv_vis + "\n"
        + "COURSE_VIDEO_AUTO_ENQUEUE=" + $cv_auto + "\n"
        + "COURSE_VIDEO_ENABLED=" + $cv_enabled + "\n"
        + "COURSE_VIDEO_RENDER_MODE=" + $cv_render + "\n"
        + "COURSE_VIDEO_SCRIPT_MODE=" + $cv_script + "\n"
        + "COURSE_VIDEO_SAY_RATE=" + $cv_say + "\n"
        + "COURSE_VIDEO_CAPTION_BACKEND=" + $cv_caption + "\n"
        + "COURSE_VIDEO_WHISPERX_MODEL=" + $cv_wx_model + "\n"
        + "COURSE_VIDEO_WHISPERX_DEVICE=" + $cv_wx_device + "\n"
        + "COURSE_VIDEO_WHISPERX_COMPUTE_TYPE=" + $cv_wx_compute + "\n"
        + "COURSE_VIDEO_KOKORO_URL=" + $cv_kokoro_url + "\n"
        + "COURSE_VIDEO_KOKORO_VOICE=" + $cv_kokoro_voice + "\n"
        + "COURSE_VIDEO_KOKORO_TIMEOUT_SECONDS=" + $cv_kokoro_timeout + "\n"
        + "SNENV"),
      "chmod 600 /opt/salesnest/course-video-worker.env",
      "aws ecr get-login-password --region $REGION | docker login --username AWS --password-stdin $(echo $IMAGE | cut -d/ -f1)",
      "docker pull $IMAGE",
      "docker stop -t 30 $CONTAINER_NAME 2>/dev/null || true",
      "docker rm -f $CONTAINER_NAME 2>/dev/null || true",
      "docker run -d --name $CONTAINER_NAME --restart unless-stopped --env-file /opt/salesnest/course-video-worker.env $IMAGE",
      "echo [deploy-course-video-worker] done",
      "docker ps --filter name=$CONTAINER_NAME"
    ]
  }')

CMD_ID=$(aws ssm send-command \
  --region "$REGION" \
  --targets "Key=tag:aws:autoscaling:groupName,Values=$ASG_NAME" \
  --document-name "AWS-RunShellScript" \
  --timeout-seconds "$SSM_TIMEOUT_SECONDS" \
  --comment "GitHub Actions deploy course-video-worker" \
  --parameters "$parameters_json" \
  --query 'Command.CommandId' \
  --output text)

echo "SSM CommandId=$CMD_ID (ASG=$ASG_NAME, waiting up to ${WAIT_SECONDS}s)…"

INSTANCE_IDS=""
for _ in $(seq 1 30); do
  INSTANCE_IDS=$(aws ssm list-command-invocations \
    --region "$REGION" \
    --command-id "$CMD_ID" \
    --query 'CommandInvocations[].InstanceId' \
    --output text 2>/dev/null || echo "")
  if [[ -n "$INSTANCE_IDS" ]]; then
    break
  fi
  sleep 2
done

if [[ -z "$INSTANCE_IDS" ]]; then
  echo "::error::No SSM command invocations registered for CommandId=$CMD_ID (ASG=$ASG_NAME)."
  echo "::error::Check that ASG instances have SSM Online and the aws:autoscaling:groupName tag."
  exit 1
fi

FAILED=0
for INSTANCE_ID in $INSTANCE_IDS; do
  echo "=== Waiting on $INSTANCE_ID ==="
  bash "$ROOT/scripts/ci/ssm-wait-command.sh" \
    "$CMD_ID" \
    "$INSTANCE_ID" \
    "$REGION" \
    "$WAIT_SECONDS" \
    10 \
    "Course-video-worker SSM deploy ($INSTANCE_ID)" || FAILED=1
done

if [[ "$FAILED" -ne 0 ]]; then
  exit 1
fi
echo "Course-video-worker deploy succeeded on: $INSTANCE_IDS"

#!/usr/bin/env bash
# Deploy course-video SQS worker to the ASG-managed EC2 instance(s) via SSM.
# Targets by ASG name (tag aws:autoscaling:groupName), with instance-id fallback.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REGION="${AWS_REGION:-us-east-2}"
IMAGE="${DEPLOY_IMAGE:?DEPLOY_IMAGE is required (…:course-video-worker)}"
SSM_TIMEOUT_SECONDS="${SSM_TIMEOUT_SECONDS:-2400}"
WAIT_SECONDS="${SSM_WAIT_SECONDS:-2280}"
CONTAINER_NAME="course-video-worker"
INSTANCE_NAME_TAG="salesnest-course-video-worker"

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required"
  exit 1
fi

# --- Resolve targets ----------------------------------------------------------
# Prefer ASG name for --targets Key=tag:aws:autoscaling:groupName.
# GitHub deploy role may lack autoscaling:Describe* — fall back to EC2 Name tag
# (ec2:DescribeInstances is allowed) and read aws:autoscaling:groupName from
# instance Tags in that same response. Last resort: SSM by instance id(s).

ASG_NAME="${COURSE_VIDEO_WORKER_ASG_NAME:-}"
INSTANCE_IDS_FALLBACK=""

if [[ -z "$ASG_NAME" || "$ASG_NAME" == "None" ]]; then
  set +e
  asg_err=$(mktemp)
  ASG_NAME=$(aws autoscaling describe-auto-scaling-groups \
    --region "$REGION" \
    --query "AutoScalingGroups[?contains(AutoScalingGroupName, \`course-video-worker\`)].AutoScalingGroupName | [0]" \
    --output text 2>"$asg_err")
  asg_rc=$?
  set -e
  if [[ $asg_rc -ne 0 || -z "$ASG_NAME" || "$ASG_NAME" == "None" || "$ASG_NAME" == "null" ]]; then
    if [[ -s "$asg_err" ]]; then
      echo "::warning::DescribeAutoScalingGroups failed (often missing IAM). Falling back to EC2 Name tag."
      sed -n '1,5p' "$asg_err" || true
    fi
    ASG_NAME=""
  fi
  rm -f "$asg_err"
fi

if [[ -z "$ASG_NAME" ]]; then
  # DescribeInstances returns Tags — no ec2:DescribeTags needed.
  mapfile -t rows < <(aws ec2 describe-instances \
    --region "$REGION" \
    --filters \
      "Name=tag:Name,Values=${INSTANCE_NAME_TAG}" \
      "Name=instance-state-name,Values=running,pending" \
    --query 'Reservations[].Instances[].[InstanceId, Tags[?Key==`aws:autoscaling:groupName`].Value | [0]]' \
    --output text)
  for row in "${rows[@]:-}"; do
    [[ -z "$row" || "$row" == "None" ]] && continue
    iid=$(echo "$row" | awk '{print $1}')
    gname=$(echo "$row" | awk '{print $2}')
    [[ -z "$iid" || "$iid" == "None" ]] && continue
    INSTANCE_IDS_FALLBACK+="${iid} "
    if [[ -n "$gname" && "$gname" != "None" && "$gname" != "null" && -z "$ASG_NAME" ]]; then
      ASG_NAME="$gname"
    fi
  done
  INSTANCE_IDS_FALLBACK=$(echo "$INSTANCE_IDS_FALLBACK" | xargs || true)
fi

if [[ -z "$ASG_NAME" && -z "$INSTANCE_IDS_FALLBACK" ]]; then
  echo "::error::Could not resolve course-video-worker targets."
  echo "::error::Looked for ASG name containing 'course-video-worker' and EC2 Name=${INSTANCE_NAME_TAG}."
  echo "::error::Confirm enable_worker_ec2=true and that the GitHub deploy role can ec2:DescribeInstances (and ideally autoscaling:DescribeAutoScalingGroups)."
  exit 1
fi

if [[ -n "$ASG_NAME" ]]; then
  echo "Resolved course-video-worker ASG: $ASG_NAME"
else
  echo "Resolved course-video-worker instance(s) (no ASG tag): $INSTANCE_IDS_FALLBACK"
fi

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

SSM_ARGS=(
  --region "$REGION"
  --document-name "AWS-RunShellScript"
  --timeout-seconds "$SSM_TIMEOUT_SECONDS"
  --comment "GitHub Actions deploy course-video-worker"
  --parameters "$parameters_json"
  --query "Command.CommandId"
  --output text
)

if [[ -n "$ASG_NAME" ]]; then
  CMD_ID=$(aws ssm send-command \
    --targets "Key=tag:aws:autoscaling:groupName,Values=$ASG_NAME" \
    "${SSM_ARGS[@]}")
  echo "SSM CommandId=$CMD_ID (ASG=$ASG_NAME, waiting up to ${WAIT_SECONDS}s)…"
else
  # shellcheck disable=SC2086
  CMD_ID=$(aws ssm send-command \
    --instance-ids $INSTANCE_IDS_FALLBACK \
    "${SSM_ARGS[@]}")
  echo "SSM CommandId=$CMD_ID (instances=$INSTANCE_IDS_FALLBACK, waiting up to ${WAIT_SECONDS}s)…"
fi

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
  if [[ -n "$INSTANCE_IDS_FALLBACK" ]]; then
    INSTANCE_IDS="$INSTANCE_IDS_FALLBACK"
    echo "::warning::list-command-invocations empty; waiting on known instance id(s): $INSTANCE_IDS"
  else
    echo "::error::No SSM command invocations registered for CommandId=$CMD_ID (ASG=${ASG_NAME:-none})."
    echo "::error::Check that instances have SSM Online and the aws:autoscaling:groupName tag."
    exit 1
  fi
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

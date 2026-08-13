#!/usr/bin/env bash
# GitHub Actions helper: deploy backend container on EC2 via SSM.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REGION="${AWS_REGION:-us-east-2}"
INSTANCE_ID="${BACKEND_INSTANCE_ID:?BACKEND_INSTANCE_ID is required}"
IMAGE="${DEPLOY_IMAGE:?DEPLOY_IMAGE is required}"
SSM_TIMEOUT_SECONDS="${SSM_TIMEOUT_SECONDS:-2400}"
WAIT_SECONDS="${SSM_WAIT_SECONDS:-2280}"

if ! command -v jq >/dev/null 2>&1; then
  echo "::error::jq is required"
  exit 1
fi

echo "Checking SSM agent for instance $INSTANCE_ID…"
ssm_info=$(aws ssm describe-instance-information \
  --region "$REGION" \
  --filters "Key=InstanceIds,Values=$INSTANCE_ID" \
  --output json 2>/dev/null || echo '{}')
ping_status=$(echo "$ssm_info" | jq -r '.InstanceInformationList[0].PingStatus // "Unknown"')
agent_version=$(echo "$ssm_info" | jq -r '.InstanceInformationList[0].AgentVersion // "unknown"')
if [ "$ping_status" != "Online" ]; then
  ec2_state=$(aws ec2 describe-instances \
    --region "$REGION" \
    --instance-ids "$INSTANCE_ID" \
    --query 'Reservations[0].Instances[0].State.Name' \
    --output text 2>/dev/null || echo "unknown")
  echo "::error::Backend EC2 SSM agent is not Online (PingStatus=$ping_status, AgentVersion=$agent_version, EC2 state=$ec2_state)."
  echo "::error::Deploy uses SSM Run Command — the instance must show Ping status Online in EC2 → Connect → Session Manager."
  echo "::error::Recovery: reboot the instance, or SSH and run scripts/ops/repair-ec2-ssm-agent.sh — see docs/AWS_BACKEND_SSM_RECOVERY.md"
  exit 1
fi
echo "SSM agent Online (version $agent_version)"

script_b64=$(base64 -w0 "$ROOT/scripts/ci/ec2-deploy-backend.sh")

parameters_json=$(jq -n \
  --arg script_b64 "$script_b64" \
  --arg region "$REGION" \
  --arg image "$IMAGE" \
  --arg debug "${DEBUG:-False}" \
  --arg frontend_url "${FRONTEND_URL:-}" \
  --arg db_mode "${DB_MODE:-}" \
  --arg supabase_url "${SUPABASE_URL:-}" \
  --arg supabase_anon_key "${SUPABASE_ANON_KEY:-}" \
  --arg supabase_service_role_key "${SUPABASE_SERVICE_ROLE_KEY:-}" \
  --arg supabase_jwt_secret "${SUPABASE_JWT_SECRET:-}" \
  --arg direct_url "${DIRECT_URL:-}" \
  --arg openai_api_key "${OPENAI_API_KEY:-}" \
  --arg gemini_api_key "${GEMINI_API_KEY:-}" \
  --arg perplexity_api_key "${PERPLEXITY_API_KEY:-}" \
  --arg serper_api_key "${SERPER_API_KEY:-}" \
  --arg zenserp_api_key "${ZENSERP_API_KEY:-}" \
  --arg brave_api_key "${BRAVE_API_KEY:-}" \
  --arg credentials_encryption_key "${CREDENTIALS_ENCRYPTION_KEY:-}" \
  --arg hubspot_client_id "${HUBSPOT_CLIENT_ID:-}" \
  --arg hubspot_client_secret "${HUBSPOT_CLIENT_SECRET:-}" \
  --arg salesforce_client_id "${SALESFORCE_CLIENT_ID:-}" \
  --arg salesforce_client_secret "${SALESFORCE_CLIENT_SECRET:-}" \
  --arg cache_mode "${CACHE_MODE:-}" \
  --arg research_cache_ttl_hours "${RESEARCH_CACHE_TTL_HOURS:-}" \
  --arg resend_api_key "${RESEND_API_KEY:-}" \
  --arg email_from "${EMAIL_FROM:-}" \
  --arg livekit_url "${LIVEKIT_URL:-}" \
  --arg livekit_api_key "${LIVEKIT_API_KEY:-}" \
  --arg livekit_api_secret "${LIVEKIT_API_SECRET:-}" \
  --arg livekit_agent_name "${LIVEKIT_AGENT_NAME:-}" \
  --arg voice_agent_internal_secret "${VOICE_AGENT_INTERNAL_SECRET:-}" \
  --arg deepgram_api_key "${DEEPGRAM_API_KEY:-}" \
  --arg course_video_kokoro_url "${COURSE_VIDEO_KOKORO_URL:-}" \
  --arg course_video_kokoro_voice "${COURSE_VIDEO_KOKORO_VOICE:-af_heart}" \
  --arg course_video_enabled "${COURSE_VIDEO_ENABLED:-true}" \
  --arg course_video_auto_enqueue "${COURSE_VIDEO_AUTO_ENQUEUE:-true}" \
  --arg course_video_s3_bucket "${COURSE_VIDEO_S3_BUCKET:-salesnest-dev-course-video-528757816162}" \
  --arg course_video_sqs_queue_url "${COURSE_VIDEO_SQS_QUEUE_URL:-https://sqs.us-east-2.amazonaws.com/528757816162/salesnest-dev-course-video-jobs}" \
  --arg course_video_cloudfront_domain "${COURSE_VIDEO_CLOUDFRONT_DOMAIN:-}" \
  --arg course_video_cloudfront_key_pair_id "${COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID:-}" \
  --arg course_video_cloudfront_signing_secret_arn "${COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN:-}" \
  '{
    commands: [
      "set -euo pipefail",
      ("export REGION=" + ($region|@sh)),
      ("export IMAGE=" + ($image|@sh)),
      "export CONTAINER_NAME=backend",
      "export PORT=8000",
      ("export DEBUG=" + ($debug|@sh)),
      ("export FRONTEND_URL=" + ($frontend_url|@sh)),
      ("export DB_MODE=" + ($db_mode|@sh)),
      ("export SUPABASE_URL=" + ($supabase_url|@sh)),
      ("export SUPABASE_ANON_KEY=" + ($supabase_anon_key|@sh)),
      ("export SUPABASE_SERVICE_ROLE_KEY=" + ($supabase_service_role_key|@sh)),
      ("export SUPABASE_JWT_SECRET=" + ($supabase_jwt_secret|@sh)),
      ("export DIRECT_URL=" + ($direct_url|@sh)),
      ("export OPENAI_API_KEY=" + ($openai_api_key|@sh)),
      ("export GEMINI_API_KEY=" + ($gemini_api_key|@sh)),
      ("export PERPLEXITY_API_KEY=" + ($perplexity_api_key|@sh)),
      ("export SERPER_API_KEY=" + ($serper_api_key|@sh)),
      ("export ZENSERP_API_KEY=" + ($zenserp_api_key|@sh)),
      ("export BRAVE_API_KEY=" + ($brave_api_key|@sh)),
      ("export CREDENTIALS_ENCRYPTION_KEY=" + ($credentials_encryption_key|@sh)),
      ("export HUBSPOT_CLIENT_ID=" + ($hubspot_client_id|@sh)),
      ("export HUBSPOT_CLIENT_SECRET=" + ($hubspot_client_secret|@sh)),
      ("export SALESFORCE_CLIENT_ID=" + ($salesforce_client_id|@sh)),
      ("export SALESFORCE_CLIENT_SECRET=" + ($salesforce_client_secret|@sh)),
      ("export CACHE_MODE=" + ($cache_mode|@sh)),
      ("export RESEARCH_CACHE_TTL_HOURS=" + ($research_cache_ttl_hours|@sh)),
      ("export RESEND_API_KEY=" + ($resend_api_key|@sh)),
      ("export EMAIL_FROM=" + ($email_from|@sh)),
      ("export LIVEKIT_URL=" + ($livekit_url|@sh)),
      ("export LIVEKIT_API_KEY=" + ($livekit_api_key|@sh)),
      ("export LIVEKIT_API_SECRET=" + ($livekit_api_secret|@sh)),
      ("export LIVEKIT_AGENT_NAME=" + ($livekit_agent_name|@sh)),
      ("export VOICE_AGENT_INTERNAL_SECRET=" + ($voice_agent_internal_secret|@sh)),
      ("export DEEPGRAM_API_KEY=" + ($deepgram_api_key|@sh)),
      ("export COURSE_VIDEO_KOKORO_URL=" + ($course_video_kokoro_url|@sh)),
      ("export COURSE_VIDEO_KOKORO_VOICE=" + ($course_video_kokoro_voice|@sh)),
      ("export COURSE_VIDEO_ENABLED=" + ($course_video_enabled|@sh)),
      ("export COURSE_VIDEO_AUTO_ENQUEUE=" + ($course_video_auto_enqueue|@sh)),
      ("export COURSE_VIDEO_S3_BUCKET=" + ($course_video_s3_bucket|@sh)),
      ("export COURSE_VIDEO_SQS_QUEUE_URL=" + ($course_video_sqs_queue_url|@sh)),
      ("export COURSE_VIDEO_CLOUDFRONT_DOMAIN=" + ($course_video_cloudfront_domain|@sh)),
      ("export COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID=" + ($course_video_cloudfront_key_pair_id|@sh)),
      ("export COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN=" + ($course_video_cloudfront_signing_secret_arn|@sh)),
      ("echo " + ($script_b64|@sh) + " | base64 -d > /tmp/salesnest-deploy-backend.sh"),
      "chmod +x /tmp/salesnest-deploy-backend.sh",
      "bash /tmp/salesnest-deploy-backend.sh",
      "rm -f /tmp/salesnest-deploy-backend.sh"
    ]
  }')

cmd_id=$(aws ssm send-command \
  --region "$REGION" \
  --instance-ids "$INSTANCE_ID" \
  --document-name "AWS-RunShellScript" \
  --timeout-seconds "$SSM_TIMEOUT_SECONDS" \
  --comment "GitHub Actions deploy backend" \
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
  "Backend SSM deploy"

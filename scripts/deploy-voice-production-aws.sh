#!/usr/bin/env bash
# Deploy LiveKit voice worker to salesnest-voice-agent EC2.
# Reads keys from apps/api/.env (gitignored).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

AWS_REGION="${AWS_REGION:-us-east-2}"
INSTANCE_ID="${VOICE_AGENT_INSTANCE_ID:-}"
if [[ -z "$INSTANCE_ID" ]]; then
  INSTANCE_ID=$(cd "$ROOT/infrastructure/awsdev/us-east-2/services/voice-agent/ec2" && terraform output -raw instance_id 2>/dev/null || echo "")
fi
if [[ -z "$INSTANCE_ID" ]]; then
  echo "Set VOICE_AGENT_INSTANCE_ID or apply voice-agent EC2 terraform first."
  exit 1
fi

BACKEND_PRIVATE_IP=$(cd "$ROOT/infrastructure/awsdev/us-east-2/services/backend/ec2" && terraform output -raw private_ip 2>/dev/null || echo "10.0.13.84")
SALESNEST_API_URL="${SALESNEST_API_URL:-http://${BACKEND_PRIVATE_IP}:8000}"
ECR_REPO="${ECR_VOICE_AGENT_REPO_NAME:-salesnest-dev-voice-agent}"
S3_BUCKET="${DEPLOY_ARTIFACT_BUCKET:-acme-salesnest-terraform-state-123456789012}"
S3_KEY="deploy/voice-agent-$(date +%Y%m%d%H%M%S).tar.gz"
CONTAINER_NAME="salesnest-voice-agent"
API_ENV="$ROOT/apps/api/.env"

if [[ ! -f "$API_ENV" ]]; then
  echo "Missing $API_ENV"
  exit 1
fi

get_env() {
  grep -E "^${1}=" "$API_ENV" | tail -1 | cut -d= -f2- | tr -d '"' | tr -d "'"
}

LIVEKIT_URL=$(get_env LIVEKIT_URL)
LIVEKIT_API_KEY=$(get_env LIVEKIT_API_KEY)
LIVEKIT_API_SECRET=$(get_env LIVEKIT_API_SECRET)
LIVEKIT_AGENT_NAME=$(get_env LIVEKIT_AGENT_NAME)
VOICE_SECRET=$(get_env VOICE_AGENT_INTERNAL_SECRET)
OPENAI_API_KEY=$(get_env OPENAI_API_KEY)
DEEPGRAM_API_KEY=$(get_env DEEPGRAM_API_KEY)
LIVEKIT_AGENT_NAME="${LIVEKIT_AGENT_NAME:-salesnest-voice}"

for v in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET VOICE_SECRET OPENAI_API_KEY DEEPGRAM_API_KEY; do
  if [[ -z "${!v:-}" ]]; then
    echo "Missing required value in $API_ENV"
    exit 1
  fi
done

echo "→ Packaging voice-agent source…"
tar --exclude='voice-agent/venv' --exclude='voice-agent/__pycache__' \
  -czf /tmp/voice-agent-deploy.tar.gz -C "$ROOT/apps" voice-agent
aws s3 cp /tmp/voice-agent-deploy.tar.gz "s3://$S3_BUCKET/$S3_KEY" --region "$AWS_REGION"
PRESIGNED_B64=$(printf '%s' "$(aws s3 presign "s3://$S3_BUCKET/$S3_KEY" --expires-in 7200 --region "$AWS_REGION")" | base64 | tr -d '\n')
ECR_URI="528757816162.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}:latest"

echo "→ Deploying $CONTAINER_NAME on $INSTANCE_ID (API=$SALESNEST_API_URL)…"
CMD_ID=$(aws ssm send-command \
  --region "$AWS_REGION" \
  --instance-ids "$INSTANCE_ID" \
  --document-name "AWS-RunShellScript" \
  --timeout-seconds 3600 \
  --comment "SalesNest voice-agent deploy" \
  --parameters commands="[
    \"set -ex\",
    \"export AWS_REGION=$AWS_REGION\",
    \"export PRESIGNED_B64=$PRESIGNED_B64\",
    \"PRESIGNED_URL=\$(echo \$PRESIGNED_B64 | base64 -d)\",
    \"export ECR_URI=$ECR_URI\",
    \"export CONTAINER_NAME=$CONTAINER_NAME\",
    \"mkdir -p /opt/salesnest /tmp/voice-deploy\",
    \"curl -fsSL \\\"\$PRESIGNED_URL\\\" -o /tmp/voice-agent-deploy.tar.gz\",
    \"rm -rf /tmp/voice-deploy && mkdir -p /tmp/voice-deploy && tar -xzf /tmp/voice-agent-deploy.tar.gz -C /tmp/voice-deploy\",
    \"cd /tmp/voice-deploy/voice-agent && docker build -t \$ECR_URI .\",
    \"echo LIVEKIT_URL=$LIVEKIT_URL > /opt/salesnest/voice-agent.env\",
    \"echo LIVEKIT_API_KEY=$LIVEKIT_API_KEY >> /opt/salesnest/voice-agent.env\",
    \"echo LIVEKIT_API_SECRET=$LIVEKIT_API_SECRET >> /opt/salesnest/voice-agent.env\",
    \"echo LIVEKIT_AGENT_NAME=$LIVEKIT_AGENT_NAME >> /opt/salesnest/voice-agent.env\",
    \"echo VOICE_AGENT_INTERNAL_SECRET=$VOICE_SECRET >> /opt/salesnest/voice-agent.env\",
    \"echo OPENAI_API_KEY=$OPENAI_API_KEY >> /opt/salesnest/voice-agent.env\",
    \"echo DEEPGRAM_API_KEY=$DEEPGRAM_API_KEY >> /opt/salesnest/voice-agent.env\",
    \"echo SALESNEST_API_URL=$SALESNEST_API_URL >> /opt/salesnest/voice-agent.env\",
    \"chmod 600 /opt/salesnest/voice-agent.env\",
    \"docker stop -t 30 \$CONTAINER_NAME 2>/dev/null || true\",
    \"docker rm -f \$CONTAINER_NAME 2>/dev/null || true\",
    \"docker run -d --name \$CONTAINER_NAME --restart unless-stopped --env-file /opt/salesnest/voice-agent.env \$ECR_URI\",
    \"sleep 5\",
    \"docker ps --filter name=\$CONTAINER_NAME\",
    \"docker logs \$CONTAINER_NAME --tail 30\"
  ]" \
  --query 'Command.CommandId' \
  --output text)

echo "SSM CommandId=$CMD_ID — waiting…"
for i in $(seq 1 180); do
  STATUS=$(aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$CMD_ID" --instance-id "$INSTANCE_ID" --query 'Status' --output text 2>/dev/null || echo "")
  case "$STATUS" in
    Success)
      aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$CMD_ID" --instance-id "$INSTANCE_ID" --query 'StandardOutputContent' --output text | tail -c 8000
      exit 0 ;;
    Failed|Cancelled|TimedOut|Undeliverable)
      aws ssm get-command-invocation --region "$AWS_REGION" --command-id "$CMD_ID" --instance-id "$INSTANCE_ID" --output json | jq '{Status, ResponseCode, StandardOutputContent, StandardErrorContent}'
      exit 1 ;;
    *) sleep 10 ;;
  esac
done
echo "Timed out"
exit 1

#!/usr/bin/env bash
# Deploy LiveKit voice worker to salesnest-voice-agent EC2.
# Reads keys from apps/api/.env (gitignored).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

AWS_REGION="${AWS_REGION:-us-east-2}"
ASG_NAME=$(cd "$ROOT/infrastructure/awsdev/us-east-2/services/voice-agent/ec2" && terraform output -raw asg_name 2>/dev/null || echo "")
if [[ -z "$ASG_NAME" ]]; then
  echo "Apply voice-agent EC2 terraform first (asg_name output required)."
  exit 1
fi

ALB_DNS_NAME=$(cd "$ROOT/infrastructure/awsdev/us-east-2/common/alb" && terraform output -raw alb_dns_name 2>/dev/null || echo "")
SALESNEST_API_URL="${SALESNEST_API_URL:-http://${ALB_DNS_NAME}}"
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

echo "→ Pushing voice-agent secrets to SSM Parameter Store…"
for NAME in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET LIVEKIT_AGENT_NAME VOICE_AGENT_INTERNAL_SECRET OPENAI_API_KEY DEEPGRAM_API_KEY; do
  case "$NAME" in
    VOICE_AGENT_INTERNAL_SECRET) VAL="$VOICE_SECRET" ;;
    *) VAL="${!NAME}" ;;
  esac
  echo "→ SSM put-parameter /salesnest/dev/voice-agent/$NAME"
  aws ssm put-parameter \
    --region "$AWS_REGION" \
    --name "/salesnest/dev/voice-agent/$NAME" \
    --type SecureString \
    --value "$VAL" \
    --overwrite >/dev/null
done

echo "→ Packaging voice-agent source…"
tar --exclude='voice-agent/venv' --exclude='voice-agent/__pycache__' \
  -czf /tmp/voice-agent-deploy.tar.gz -C "$ROOT/apps" voice-agent
aws s3 cp /tmp/voice-agent-deploy.tar.gz "s3://$S3_BUCKET/$S3_KEY" --region "$AWS_REGION"
PRESIGNED_B64=$(printf '%s' "$(aws s3 presign "s3://$S3_BUCKET/$S3_KEY" --expires-in 7200 --region "$AWS_REGION")" | base64 | tr -d '\n')
ECR_URI="528757816162.dkr.ecr.${AWS_REGION}.amazonaws.com/${ECR_REPO}:latest"

echo "→ Deploying $CONTAINER_NAME on $ASG_NAME (API=$SALESNEST_API_URL)…"
CMD_ID=$(aws ssm send-command \
  --region "$AWS_REGION" \
  --targets "Key=tag:aws:autoscaling:groupName,Values=$ASG_NAME" \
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
    \"echo → ECR login and push \$ECR_URI\",
    \"aws ecr get-login-password --region \$AWS_REGION | docker login --username AWS --password-stdin \$(echo \$ECR_URI | cut -d/ -f1)\",
    \"docker push \$ECR_URI\",
    \"echo → ECR push complete\",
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
    \"docker run -d --name \$CONTAINER_NAME --restart unless-stopped -p 8080:8080 --env-file /opt/salesnest/voice-agent.env \$ECR_URI\",
    \"sleep 5\",
    \"docker ps --filter name=\$CONTAINER_NAME\",
    \"docker logs \$CONTAINER_NAME --tail 30\"
  ]" \
  --query 'Command.CommandId' \
  --output text)

echo "SSM CommandId=$CMD_ID — waiting…"

INSTANCE_IDS=""
for i in $(seq 1 30); do
  INSTANCE_IDS=$(aws ssm list-command-invocations \
    --region "$AWS_REGION" \
    --command-id "$CMD_ID" \
    --query 'CommandInvocations[].InstanceId' \
    --output text 2>/dev/null || echo "")
  if [[ -n "$INSTANCE_IDS" ]]; then
    break
  fi
  sleep 2
done

if [[ -z "$INSTANCE_IDS" ]]; then
  echo "No SSM command invocations registered for CommandId=$CMD_ID (ASG=$ASG_NAME)."
  exit 1
fi

FAILED=0
for INSTANCE_ID in $INSTANCE_IDS; do
  DONE=0
  for i in $(seq 1 180); do
    STATUS=$(aws ssm get-command-invocation \
      --region "$AWS_REGION" \
      --command-id "$CMD_ID" \
      --instance-id "$INSTANCE_ID" \
      --query 'Status' \
      --output text 2>/dev/null || echo "")
    case "$STATUS" in
      Success)
        echo "=== $INSTANCE_ID Success ==="
        aws ssm get-command-invocation \
          --region "$AWS_REGION" \
          --command-id "$CMD_ID" \
          --instance-id "$INSTANCE_ID" \
          --query 'StandardOutputContent' \
          --output text | tail -c 8000
        DONE=1
        break
        ;;
      Failed|Cancelled|TimedOut|Undeliverable)
        echo "=== $INSTANCE_ID $STATUS ==="
        aws ssm get-command-invocation \
          --region "$AWS_REGION" \
          --command-id "$CMD_ID" \
          --instance-id "$INSTANCE_ID" \
          --query 'StandardErrorContent' \
          --output text || true
        FAILED=1
        DONE=1
        break
        ;;
      *)
        sleep 10
        ;;
    esac
  done
  if [[ "$DONE" -eq 0 ]]; then
    echo "=== $INSTANCE_ID Timed out waiting for SSM status ==="
    FAILED=1
  fi
done

if [[ "$FAILED" -ne 0 ]]; then
  exit 1
fi
exit 0

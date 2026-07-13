#!/usr/bin/env bash
# Run from repo root. Prints values for GitHub Actions secrets and variables.
# Usage: ./infrastructure/scripts/get-github-secrets-and-vars.sh

set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

echo "=== GitHub Secrets (Settings → Secrets and variables → Actions → Secrets) ==="
echo ""

echo "AWS_ROLE_ARN_TO_ASSUME:"
(cd infrastructure/awsdev/us-east-2/account/github-oidc && terraform output -raw role_arn 2>/dev/null) || echo "  (run: cd infrastructure/awsdev/us-east-2/account/github-oidc && terraform output -raw role_arn)"
echo ""

echo "BACKEND_INSTANCE_ID:"
(cd infrastructure/awsdev/us-east-2/services/backend/ec2 && terraform output -raw instance_id 2>/dev/null) || echo "  (run: cd infrastructure/awsdev/us-east-2/services/backend/ec2 && terraform output -raw instance_id)"
echo ""

echo "VOICE_AGENT_INSTANCE_ID:"
(cd infrastructure/awsdev/us-east-2/services/voice-agent/ec2 && terraform output -raw instance_id 2>/dev/null) || echo "  (run: cd infrastructure/awsdev/us-east-2/services/voice-agent/ec2 && terraform output -raw instance_id)"
echo ""

echo "VOICE_AGENT_API_URL (GitHub variable):"
BACKEND_IP=$(cd infrastructure/awsdev/us-east-2/services/backend/ec2 && terraform output -raw private_ip 2>/dev/null || echo "10.0.13.84")
echo "  http://${BACKEND_IP}:8000"
echo ""

echo "FRONTEND_INSTANCE_ID:"
(cd infrastructure/awsdev/us-east-2/services/frontend/ec2 && terraform output -raw instance_id 2>/dev/null) || echo "  (run: cd infrastructure/awsdev/us-east-2/services/frontend/ec2 && terraform output -raw instance_id)"
echo ""

echo "=== GitHub Variables (Settings → Secrets and variables → Actions → Variables) ==="
echo ""

echo "ECR_BACKEND_REPO_NAME:"
(cd infrastructure/awsdev/us-east-2/services/backend/ecr && terraform output -raw repository_name 2>/dev/null) || echo "  salesnest-dev-backend"
echo ""

echo "ECR_FRONTEND_REPO_NAME:"
(cd infrastructure/awsdev/us-east-2/services/frontend/ecr && terraform output -raw repository_name 2>/dev/null) || echo "  salesnest-dev-frontend"
echo ""

echo "ECR_VOICE_AGENT_REPO_NAME:"
(cd infrastructure/awsdev/us-east-2/services/voice-agent/ecr && terraform output -raw repository_name 2>/dev/null) || echo "  salesnest-dev-voice-agent"

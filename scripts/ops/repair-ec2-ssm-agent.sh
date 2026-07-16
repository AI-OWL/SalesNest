#!/usr/bin/env bash
# Run ON the EC2 host (SSH) when SSM Ping status is Offline.
# Fixes: "unable to acquire credentials" / "unable to build RSA signature"
set -euo pipefail

echo "==> SalesNest SSM agent repair $(date -u +%Y-%m-%dT%H:%M:%SZ)"

if [ "$(id -u)" -ne 0 ]; then
  echo "Re-run with sudo: sudo bash $0"
  exit 1
fi

echo "==> Disk usage"
df -h / /var/log || true

echo "==> Sync time (clock skew breaks SSM signatures)"
yum install -y chrony amazon-ssm-agent 2>/dev/null || true
systemctl enable chronyd amazon-ssm-agent 2>/dev/null || true
systemctl start chronyd 2>/dev/null || true
chronyc makestep 2>/dev/null || chronyc waitsync 30 0.1 0 0 2 || true
timedatectl status 2>/dev/null || date -u

echo "==> Free Docker disk (full disks break SSM)"
docker system prune -f >/dev/null 2>&1 || true

echo "==> Verify IMDSv2 + instance profile"
TOKEN=$(curl -sf -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600")
ROLE=$(curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/iam/security-credentials/ | head -1)
if [ -z "$ROLE" ]; then
  echo "ERROR: No IAM role on instance profile. Re-attach the EC2 IAM role in AWS console or terraform apply."
  exit 1
fi
echo "IAM role: $ROLE"
curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
  "http://169.254.169.254/latest/meta-data/iam/security-credentials/$ROLE" | head -c 200
echo ""

echo "==> Restart SSM agent"
systemctl stop amazon-ssm-agent 2>/dev/null || true
rm -f /var/lib/amazon/ssm/registration /var/lib/amazon/ssm/Vault/Store/RegistrationKey 2>/dev/null || true
systemctl start amazon-ssm-agent
sleep 3
systemctl status amazon-ssm-agent --no-pager || true

echo "==> Recent SSM agent log"
tail -n 40 /var/log/amazon/ssm/amazon-ssm-agent.log 2>/dev/null || true

echo ""
echo "Done. Wait 1–2 minutes, then refresh EC2 → Connect → Session Manager."
echo "Ping status should become Online. Re-run the GitHub deploy workflow."

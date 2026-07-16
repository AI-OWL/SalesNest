# Backend EC2 — SSM agent offline (deploy blocked)

> **Instance status check failed after reboot?** See [AWS_BACKEND_INSTANCE_RECOVERY.md](./AWS_BACKEND_INSTANCE_RECOVERY.md) first — stop the instance, change to `t3.small`+, expand disk, then start.

GitHub Actions deploys the backend via **SSM Run Command**. If the instance shows:

```text
Ping status: Offline
SSM Agent unable to acquire credentials: ... RequestManagedInstanceRoleToken: unable to build RSA signature
```

deploy will fail before any script runs on the host.

## Quick fix (try in order)

### 1. Reboot the instance (no SSH)

AWS Console → EC2 → `salesnest-dev-backend` → **Instance state → Reboot**.

Wait 3–5 minutes, then check **Connect → Session Manager** tab. If Ping status is **Online**, re-run the GitHub Actions deploy.

### 2. SSH repair script

The backend security group allows SSH (port 22). From a machine with the instance key:

```bash
ssh ec2-user@<backend-public-ip>
sudo bash -s < scripts/ops/repair-ec2-ssm-agent.sh
```

Or copy the script to the host and run with `sudo`.

### 3. Verify IAM role

EC2 → instance → **Security** tab → **IAM role** must be set (e.g. `salesnest-dev-backend-...`).

The role needs `AmazonSSMManagedInstanceCore` (configured in Terraform `infrastructure/modules/aws/ec2`).

### 4. Check disk space

Full root volume breaks SSM and Docker:

```bash
df -h /
sudo docker system prune -af
```

Backend root volume is 40 GB; large backend images (Playwright/Chromium) can fill it.

## After SSM is Online

1. Confirm Session Manager connects in the AWS console.
2. Re-run the failed **Deploy Backend to EC2** job (or push to `main`).
3. Ensure `/opt/salesnest/backend.env` exists on the host (created by Terraform user_data).

## Prevention (Terraform)

`infrastructure/modules/aws/ec2` user_data now:

- Installs `chrony` + `amazon-ssm-agent`
- Waits for IMDSv2 instance profile before starting SSM
- Installs a cron watchdog that restarts SSM if the agent stops

Apply on next instance replace:

```bash
cd infrastructure/awsdev/us-east-2/services/backend/ec2
terraform plan
```

Replacing the instance applies the new bootstrap; existing instances need the SSH repair script once.

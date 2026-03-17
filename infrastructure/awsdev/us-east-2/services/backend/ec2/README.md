# Stack: Backend EC2

**What this Terraform does:** Launches the single EC2 instance that runs the backend container.

It reads from **network** (subnet), **security-groups** (backend SG), and **backend/ecr** (repository URL) and calls the **ec2** module. The instance gets an IAM role for ECR pull and SSM; user_data installs Docker and runs the backend container on port 8000. GitHub Actions deploy uses SSM Send-Command to pull the latest image and restart the container.

**Depends on:** Network, security-groups, backend ECR.

**Apply order:** After those three. Save `terraform output instance_id` for the GitHub secret `BACKEND_INSTANCE_ID`. The backend should expose `GET /health` for ALB health checks.

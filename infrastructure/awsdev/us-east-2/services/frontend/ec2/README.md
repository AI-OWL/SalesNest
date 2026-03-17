# Stack: Frontend EC2

**What this Terraform does:** Launches the single EC2 instance that runs the frontend container.

It reads from **network** (subnet), **security-groups** (frontend SG), and **frontend/ecr** (repository URL) and calls the **ec2** module. The instance gets an IAM role for ECR pull and SSM; user_data installs Docker and runs the frontend container on port 3000. GitHub Actions deploy uses SSM Send-Command to pull the latest image and restart the container.

**Depends on:** Network, security-groups, frontend ECR.

**Apply order:** After those three. Save `terraform output instance_id` for the GitHub secret `FRONTEND_INSTANCE_ID`.

# Stack: Backend ECR

**What this Terraform does:** Creates the ECR repository for the backend Docker image.

It calls the **ecr** module with `repository_name = "backend"` (resulting in a name like `salesnest-dev-backend`). The deploy workflow pushes the backend image here; the backend EC2 instance pulls from this repo.

**Depends on:** Bootstrap (for S3 backend).

**Apply order:** After bootstrap; before backend EC2. Use the repository name in GitHub variables (`ECR_BACKEND_REPO_NAME`) and in the account/github-oidc stack if you use OIDC.

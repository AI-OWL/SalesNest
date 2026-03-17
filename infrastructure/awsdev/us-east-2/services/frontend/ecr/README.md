# Stack: Frontend ECR

**What this Terraform does:** Creates the ECR repository for the frontend Docker image.

It calls the **ecr** module with `repository_name = "frontend"` (resulting in a name like `salesnest-dev-frontend`). The deploy workflow pushes the frontend image here; the frontend EC2 instance pulls from this repo.

**Depends on:** Bootstrap (for S3 backend).

**Apply order:** After bootstrap; before frontend EC2. Use the repository name in GitHub variables (`ECR_FRONTEND_REPO_NAME`) and in the account/github-oidc stack if you use OIDC.

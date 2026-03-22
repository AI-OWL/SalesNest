# Module: ECR

**What this module does:** Creates a single ECR repository and an optional lifecycle policy.

- **ECR repository** for Docker images, named from project, environment, and repository name (e.g. `salesnest-dev-backend`).
- **Lifecycle policy:** Keeps only the last N images to limit storage cost.

Used by `services/backend/ecr` and `services/frontend/ecr`. The deploy workflow pushes images to these repos; EC2 instances pull from them.

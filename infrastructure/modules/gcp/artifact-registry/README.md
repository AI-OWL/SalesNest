# Module: GCP Artifact Registry (Docker)

**What this module does:** Creates regional Docker repositories with retention and scanning, mirroring `modules/aws/ecr`.

| AWS ECR | GCP (this module) |
|---------|-------------------|
| `aws_ecr_repository` | `google_artifact_registry_repository` (`format = DOCKER`) |
| `name = project-environment-repo` | `repository_id = project-environment-repo` |
| `image_tag_mutability = MUTABLE` | `docker_config.immutable_tags = false` |
| `scan_on_push = true` | No field on `google_artifact_registry_repository` in provider ~> 5.0; enable Artifact Analysis / scanning via org policy or console (no exact 1:1 in this module) |
| Lifecycle `imageCountMoreThan` + expire | `cleanup_policy` with `most_recent_versions.keep_count` |
| `AES256` encryption | Google-managed encryption at rest (default; no extra config) |

**API:** Enable `artifactregistry.googleapis.com` before apply:

```bash
gcloud services enable artifactregistry.googleapis.com --project=PROJECT_ID
```

Image tags and digests are pushed outside Terraform (CI/CD). This module does not store image contents.

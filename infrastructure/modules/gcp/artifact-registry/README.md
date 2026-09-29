# Module: GCP Artifact Registry (Docker)

**What this module does:** Creates regional Docker repositories with retention and scanning, mirroring `modules/aws/ecr`.

| AWS ECR | GCP (this module) |
|---------|-------------------|
| `aws_ecr_repository` | `google_artifact_registry_repository` (`format = DOCKER`) |
| `name = project-environment-repo` | `repository_id = project-environment-repo` |
| `image_tag_mutability = MUTABLE` | `docker_config.immutable_tags = false` |
| `scan_on_push = true` | No field on `google_artifact_registry_repository` in provider ~> 5.0; enable Artifact Analysis / scanning via org policy or console (no exact 1:1 in this module) |
| Lifecycle `imageCountMoreThan` + expire | `delete-all` (DELETE, `tag_state = ANY`) + `keep-recent` (KEEP, `most_recent_versions.keep_count`); keep wins when both apply |
| `AES256` encryption | Google-managed encryption at rest (default; no extra config) |

**Cleanup dry run:** `cleanup_policy_dry_run` (default `true`) maps to the repository’s `cleanup_policy_dry_run` argument. In dry run, Artifact Registry does not delete images; a background job records what *would* be removed (often within ~1 day). Review [Cloud Logging audit logs](https://cloud.google.com/artifact-registry/docs/repositories/cleanup-policy#dry-run) with `protoPayload.request.validateOnly=true`, then set `cleanup_policy_dry_run = false` when retention looks correct.

Example log query (replace project, location, repository):

```bash
gcloud logging read 'protoPayload.serviceName="artifactregistry.googleapis.com" AND protoPayload.request.parent="projects/PROJECT_ID/locations/LOCATION/repositories/REPOSITORY/packages/-" AND protoPayload.request.validateOnly=true' --project=PROJECT_ID --limit=20
```

**API:** Enable `artifactregistry.googleapis.com` before apply:

```bash
gcloud services enable artifactregistry.googleapis.com --project=PROJECT_ID
```

Image tags and digests are pushed outside Terraform (CI/CD). This module does not store image contents.

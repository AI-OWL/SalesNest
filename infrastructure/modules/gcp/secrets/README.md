# Module: GCP Secret Manager

**What this module does:** Creates Secret Manager **secret containers** only (no versions), matching AWS SSM Parameter Store paths used at boot by the compute module.

| AWS | GCP (this module) |
|-----|-------------------|
| SSM parameter `/salesnest/{env}/...` | `google_secret_manager_secret` with `secret_id = {project}-{env}-{NAME}` |
| Parameter value in SSM / deploy script | **Not in Terraform** — add versions out of band |

**API:** Enable `secretmanager.googleapis.com` before apply:

```bash
gcloud services enable secretmanager.googleapis.com --project=PROJECT_ID
```

**Secret values** are never stored in Terraform state. After apply, add each value as a new version (avoid echoing secrets to the shell history):

```bash
printf '%s' "$VALUE" | gcloud secrets versions add SECRET_ID --data-file=-
```

Replace `SECRET_ID` with the full secret id (e.g. `salesnest-dev-OPENAI_API_KEY`). The compute module reads `versions/latest` at instance boot.

IAM: this module does not grant accessors; the compute service account uses project-level `secretAccessor` today (see compute module TODO).

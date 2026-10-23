# Module: GitHub OIDC (Workload Identity Federation)

**What this module does:** Lets GitHub Actions authenticate to GCP without long-lived keys. **By default** (`enable_terraform_accounts = false`) this matches the AWS `github-oidc` stack: a single **deploy** identity (`sn-app-deploy`) trusted only from `allowed_branches` on `github_org/github_repo`.

| AWS (`awsdev/.../github-oidc`) | GCP (this module) |
|--------------------------------|-------------------|
| `aws_iam_openid_connect_provider` | `google_iam_workload_identity_pool` + `google_iam_workload_identity_pool_provider` (issuer `https://token.actions.githubusercontent.com`) |
| IAM role trust `StringLike` on `sub` for `ref:` | `attribute.ref` + `google_service_account_iam_member` `principalSet` … `/attribute.ref/refs/heads/main` |
| Repo-scoped trust | Provider `attribute_condition` on `assertion.repository` + `principalSet` … `/attribute.repository/ORG/REPO` |
| Artifact Registry | `roles/artifactregistry.repoAdmin` on listed repos (push + wipe old digests) |
| SSM `SendCommand` deploy | `roles/compute.instanceAdmin.v1` + `roles/iam.serviceAccountUser` on VM service accounts (rolling replace / MIG update from CI) |

**app-deploy (always created)** — Push to configured Artifact Registry repos, update instance groups, add secret versions (`roles/secretmanager.secretVersionAdder`), list secret metadata for CI verification (`roles/secretmanager.viewer` — no `secretmanager.versions.access`), act as listed VM service accounts. WIF only for `allowed_branches` on the configured repo (same trust shape as the AWS deploy role).

**Optional Terraform CI (`enable_terraform_accounts = true`)** — Also creates **tf-plan** and **tf-apply** service accounts:

- **tf-plan** — `roles/viewer` on the project; `roles/storage.objectUser` on the state bucket only (read state + lock). Any branch or pull request from the repo via WIF.
- **tf-apply** — Project roles from `tf_apply_roles` (near-owner power: compute, network, LB, DNS, Artifact Registry, Secret Manager, SA admin, project IAM admin); `roles/storage.objectAdmin` on the state bucket only. WIF only for `allowed_branches`.

> **Warning:** Only enable Terraform accounts if you run `terraform plan` / `apply` from GitHub. **tf-apply** can change almost all project resources. Require **branch protection** on `allowed_branches` and a **GitHub Environment** with required reviewers before apply jobs use tf-apply.

**Bootstrap:** The pool, provider, and service accounts must be created once by a human principal with sufficient access (typically **Owner** on the project, or equivalent) before GitHub workflows can use `google-github-actions/auth`. This stack cannot self-bootstrap from GitHub until it exists.

**Workflow secrets (examples):** Set `workload_identity_provider` to `terraform output workload_identity_provider` and `service_account` to `app_deploy_service_account_email` for deploy workflows (or the tf-* outputs when Terraform CI is enabled).

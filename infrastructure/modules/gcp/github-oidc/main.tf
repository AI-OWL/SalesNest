# ------------------------------------------------------------------------------
# GitHub Actions Workload Identity Federation + deploy / Terraform service accounts
# ------------------------------------------------------------------------------

locals {
  repo_full = "${var.github_org}/${var.github_repo}"

  wif_repo_principal = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github.name}/attribute.repository/${local.repo_full}"

  # Provider-level filter: one repo; only listed refs may exchange tokens (deploy / tf-apply).
  wif_attribute_condition = "assertion.repository == \"${local.repo_full}\" && assertion.ref in [${join(", ", [for ref in var.allowed_branches : "\"${ref}\""])}]"
}

resource "google_iam_workload_identity_pool" "github" {
  project                   = var.project_id
  workload_identity_pool_id = var.workload_identity_pool_id
  display_name              = "GitHub Actions"
  description               = "OIDC federation for ${local.repo_full}"
}

resource "google_iam_workload_identity_pool_provider" "github" {
  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github.workload_identity_pool_id
  workload_identity_pool_provider_id = var.workload_identity_provider_id
  display_name                       = "GitHub"
  description                        = "https://token.actions.githubusercontent.com"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  attribute_condition = local.wif_attribute_condition

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

# ------------------------------------------------------------------------------
# Service accounts
# ------------------------------------------------------------------------------

resource "google_service_account" "tf_plan" {
  count = var.enable_terraform_accounts ? 1 : 0

  project      = var.project_id
  account_id   = "sn-tf-plan"
  display_name = "GitHub Actions Terraform plan (${local.repo_full})"
}

resource "google_service_account" "tf_apply" {
  count = var.enable_terraform_accounts ? 1 : 0

  project      = var.project_id
  account_id   = "sn-tf-apply"
  display_name = "GitHub Actions Terraform apply (${local.repo_full})"
}

resource "google_service_account" "app_deploy" {
  project      = var.project_id
  account_id   = "sn-app-deploy"
  display_name = "GitHub Actions app deploy (${local.repo_full})"
}

# ------------------------------------------------------------------------------
# tf-plan: read-only project + state objectUser (locks)
# ------------------------------------------------------------------------------

resource "google_project_iam_member" "tf_plan_viewer" {
  count = var.enable_terraform_accounts ? 1 : 0

  project = var.project_id
  role    = "roles/viewer"
  member  = "serviceAccount:${google_service_account.tf_plan[0].email}"
}

resource "google_storage_bucket_iam_member" "tf_plan_state" {
  count = var.enable_terraform_accounts ? 1 : 0

  bucket = var.state_bucket_name
  role   = "roles/storage.objectUser"
  member = "serviceAccount:${google_service_account.tf_plan[0].email}"
}

resource "google_service_account_iam_member" "tf_plan_wif" {
  count = var.enable_terraform_accounts ? 1 : 0

  service_account_id = google_service_account.tf_plan[0].name
  role               = "roles/iam.workloadIdentityUser"
  member             = local.wif_repo_principal
}

# ------------------------------------------------------------------------------
# tf-apply: project roles + state objectAdmin; WIF limited to allowed_branches
# ------------------------------------------------------------------------------

resource "google_project_iam_member" "tf_apply" {
  for_each = var.enable_terraform_accounts ? toset(var.tf_apply_roles) : toset([])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.tf_apply[0].email}"
}

resource "google_storage_bucket_iam_member" "tf_apply_state" {
  count = var.enable_terraform_accounts ? 1 : 0

  bucket = var.state_bucket_name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.tf_apply[0].email}"
}

resource "google_service_account_iam_member" "tf_apply_wif" {
  count = var.enable_terraform_accounts ? 1 : 0

  service_account_id = google_service_account.tf_apply[0].name
  role               = "roles/iam.workloadIdentityUser"
  member             = local.wif_repo_principal
}

# ------------------------------------------------------------------------------
# app-deploy: AR writer (scoped), MIG roll, SA user, secrets; WIF per branch
# ------------------------------------------------------------------------------

resource "google_project_iam_member" "app_deploy_compute" {
  project = var.project_id
  role    = "roles/compute.instanceAdmin.v1"
  member  = "serviceAccount:${google_service_account.app_deploy.email}"
}

resource "google_project_iam_custom_role" "app_deploy_health_check_use" {
  role_id = "salesnestDeployHealthCheckUse"
  title   = "SalesNest deploy - use health checks"
  project = var.project_id
  permissions = [
    "compute.healthChecks.use",
    "compute.healthChecks.useReadOnly",
    "compute.regionHealthChecks.use",
    "compute.regionHealthChecks.useReadOnly",
  ]
}

resource "google_project_iam_member" "app_deploy_health_check_use" {
  project = var.project_id
  role    = google_project_iam_custom_role.app_deploy_health_check_use.id
  member  = "serviceAccount:${google_service_account.app_deploy.email}"
}

resource "google_project_iam_member" "app_deploy_secret_version_adder" {
  project = var.project_id
  role    = "roles/secretmanager.secretVersionAdder"
  member  = "serviceAccount:${google_service_account.app_deploy.email}"
}

# Metadata only (versions.list / versions.get): lets gcp-load-secrets.yml verify latest version state without secretmanager.versions.access.
resource "google_project_iam_member" "app_deploy_secret_viewer" {
  project = var.project_id
  role    = "roles/secretmanager.viewer"
  member  = "serviceAccount:${google_service_account.app_deploy.email}"
}

# repoAdmin (not writer) so deploy can wipe old digests before each push.
resource "google_artifact_registry_repository_iam_member" "app_deploy_ar_repo_admin" {
  for_each = toset(var.artifact_registry_repos)

  project    = var.project_id
  location   = regex("^projects/[^/]+/locations/([^/]+)/repositories/", each.value)[0]
  repository = regex("^projects/[^/]+/locations/[^/]+/repositories/(.+)$", each.value)[0]
  role       = "roles/artifactregistry.repoAdmin"
  member     = "serviceAccount:${google_service_account.app_deploy.email}"
}

resource "google_service_account_iam_member" "app_deploy_sa_user" {
  for_each = toset(var.vm_service_account_emails)

  service_account_id = "projects/${var.project_id}/serviceAccounts/${each.value}"
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.app_deploy.email}"
}

resource "google_service_account_iam_member" "app_deploy_wif" {
  service_account_id = google_service_account.app_deploy.name
  role               = "roles/iam.workloadIdentityUser"
  member             = local.wif_repo_principal
}

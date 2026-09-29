# ------------------------------------------------------------------------------
# Dev Secret Manager containers (us-east5) — values added outside Terraform
# ------------------------------------------------------------------------------

module "secrets" {
  source = "../../../../modules/gcp/secrets"

  project_id   = var.project_id
  project_name = var.project_name
  environment  = var.environment
  secret_names = var.secret_names
}

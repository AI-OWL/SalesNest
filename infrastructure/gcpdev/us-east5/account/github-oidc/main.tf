# ------------------------------------------------------------------------------
# GitHub Workload Identity Federation (us-east5 account)
# ------------------------------------------------------------------------------

module "github_oidc" {
  source = "../../../../modules/gcp/github-oidc"

  project_id                = var.project_id
  github_org                = var.github_org
  github_repo               = var.github_repo
  allowed_branches          = var.allowed_branches
  enable_terraform_accounts = var.enable_terraform_accounts
  state_bucket_name         = var.state_bucket_name
  artifact_registry_repos   = var.artifact_registry_repos
  vm_service_account_emails = var.vm_service_account_emails
}

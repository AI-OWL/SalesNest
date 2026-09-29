output "workload_identity_provider" {
  description = "Workload Identity Provider for google-github-actions/auth"
  value       = module.github_oidc.workload_identity_provider
}

output "tf_plan_service_account_email" {
  description = "Terraform plan service account email; null when enable_terraform_accounts is false"
  value       = module.github_oidc.tf_plan_service_account_email
}

output "tf_apply_service_account_email" {
  description = "Terraform apply service account email; null when enable_terraform_accounts is false"
  value       = module.github_oidc.tf_apply_service_account_email
}

output "app_deploy_service_account_email" {
  description = "Application deploy service account email"
  value       = module.github_oidc.app_deploy_service_account_email
}

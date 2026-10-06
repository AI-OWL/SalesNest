output "workload_identity_provider" {
  description = "Full Workload Identity Provider resource name for google-github-actions/auth workload_identity_provider"
  value       = google_iam_workload_identity_pool_provider.github.name
}

output "tf_plan_service_account_email" {
  description = "Service account email for Terraform plan jobs; null when enable_terraform_accounts is false"
  value       = var.enable_terraform_accounts ? google_service_account.tf_plan[0].email : null
}

output "tf_apply_service_account_email" {
  description = "Service account email for Terraform apply on allowed branches; null when enable_terraform_accounts is false"
  value       = var.enable_terraform_accounts ? google_service_account.tf_apply[0].email : null
}

output "app_deploy_service_account_email" {
  description = "Service account email for container build/push and MIG rolling updates"
  value       = google_service_account.app_deploy.email
}

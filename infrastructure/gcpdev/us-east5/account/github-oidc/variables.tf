variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region (provider default region)"
  type        = string
  default     = "us-east5"
}

variable "project_name" {
  description = "Project name for resource naming and tags"
  type        = string
  default     = "salesnest"
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
  default     = "dev"
}

variable "github_org" {
  description = "GitHub organization or username"
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name"
  type        = string
}

variable "allowed_branches" {
  description = "Git refs allowed to run app-deploy (and tf-apply when enable_terraform_accounts is true)"
  type        = list(string)
  default     = ["refs/heads/main"]
}

variable "enable_terraform_accounts" {
  description = "Create tf-plan and tf-apply service accounts for Terraform CI (default false matches AWS deploy-only)"
  type        = bool
  default     = false
}

variable "state_bucket_name" {
  description = "GCS bucket for Terraform remote state (used when enable_terraform_accounts is true)"
  type        = string
  default     = ""
}

variable "artifact_registry_repos" {
  description = "Artifact Registry repository IDs for app-deploy (projects/PROJECT/locations/REGION/repositories/REPO)"
  type        = list(string)
  default     = []
}

variable "vm_service_account_emails" {
  description = "VM service account emails app-deploy may impersonate"
  type        = list(string)
  default     = []
}

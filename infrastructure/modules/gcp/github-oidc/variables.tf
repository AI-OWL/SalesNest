variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "github_org" {
  description = "GitHub organization or username (e.g. my-org)"
  type        = string
}

variable "github_repo" {
  description = "GitHub repository name (e.g. SalesNest)"
  type        = string
}

variable "allowed_branches" {
  description = "Git ref values that may use app-deploy (and tf-apply when enable_terraform_accounts is true), e.g. refs/heads/main"
  type        = list(string)
  default     = ["refs/heads/main"]
}

variable "enable_terraform_accounts" {
  description = "Create tf-plan and tf-apply service accounts for Terraform CI (default false matches AWS deploy-only github-oidc)"
  type        = bool
  default     = false
}

variable "state_bucket_name" {
  description = "GCS bucket used for Terraform remote state (required when enable_terraform_accounts is true)"
  type        = string
  default     = ""
}

variable "artifact_registry_repos" {
  description = "Artifact Registry repository IDs for app-deploy push (projects/PROJECT/locations/REGION/repositories/REPO)"
  type        = list(string)
  default     = []
}

variable "vm_service_account_emails" {
  description = "GCE service account emails app-deploy may act as (roles/iam.serviceAccountUser)"
  type        = list(string)
  default     = []
}

variable "workload_identity_pool_id" {
  description = "Workload Identity Pool ID (short id, not full resource name)"
  type        = string
  default     = "github-actions"
}

variable "workload_identity_provider_id" {
  description = "Workload Identity Provider ID within the pool"
  type        = string
  default     = "github"
}

variable "tf_apply_roles" {
  description = "Project-level IAM roles granted to the tf-apply service account (review before apply)"
  type        = list(string)
  default = [
    "roles/compute.instanceAdmin.v1",
    "roles/compute.networkAdmin",
    "roles/compute.loadBalancerAdmin",
    "roles/dns.admin",
    "roles/artifactregistry.admin",
    "roles/secretmanager.admin",
    "roles/iam.serviceAccountAdmin",
    "roles/resourcemanager.projectIamAdmin",
  ]
}

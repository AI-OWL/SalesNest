variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-east4"
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
  default     = "salesnest"
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
  default     = "dev"
}

variable "state_bucket_name" {
  description = "GCS bucket name for Terraform remote state (must match network stack backend)"
  type        = string
}

variable "container_image" {
  description = "Full container image reference for the backend service"
  type        = string
}

variable "app_env_vars" {
  description = "Plain (non-secret) environment variables passed to the backend container"
  type        = map(string)
  default     = {}
}

variable "fail_on_missing_secret" {
  description = "Fail VM startup when a Secret Manager secret is missing or empty; set false while bootstrapping secrets"
  type        = bool
  default     = true
}

variable "zones" {
  description = "Restrict the regional MIG to these zones; empty list uses the compute module automatic zone selection (up to three UP zones in the region)"
  type        = list(string)
  default     = []
}

variable "machine_type" {
  description = "GCE machine type for backend MIG instances (e2-small by default; try e2-medium if the dashboard load gets the VM replaced)"
  type        = string
  default     = "e2-small"
}

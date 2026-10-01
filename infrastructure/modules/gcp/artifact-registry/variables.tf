variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region for regional Artifact Registry repositories"
  type        = string
}

variable "project_name" {
  description = "Project name prefix for repository IDs (matches AWS ECR naming)"
  type        = string
}

variable "environment" {
  description = "Environment prefix for repository IDs (e.g. dev, prod)"
  type        = string
}

variable "repositories" {
  description = "Short repository names (e.g. backend, frontend); full ID is project_name-environment-name"
  type        = list(string)
}

variable "image_retention_count" {
  description = "Maximum number of image versions to retain per repository (ECR lifecycle equivalent)"
  type        = number
  default     = 10
}

variable "cleanup_policy_dry_run" {
  description = "When true, cleanup policies only log what would be deleted; set false after reviewing dry-run logs"
  type        = bool
  default     = true
}

variable "labels" {
  description = "Labels applied to each repository"
  type        = map(string)
  default     = {}
}

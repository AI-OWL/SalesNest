variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region"
  type        = string
  default     = "us-east5"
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
  description = "Full container image reference for the frontend service"
  type        = string
}

variable "api_public_url" {
  description = "Public API base URL passed to the frontend container (must match the TLS certificate hostname)"
  type        = string
  default     = "https://salesnest.org"
}

variable "zones" {
  description = "Restrict the regional MIG to these zones; empty list uses the compute module automatic zone selection (up to three UP zones in the region)"
  type        = list(string)
  default     = []
}

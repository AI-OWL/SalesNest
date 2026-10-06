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
  description = "Full container image reference for the voice-agent service"
  type        = string
}

variable "app_env_vars" {
  description = "Plain (non-secret) environment variables passed to the voice-agent container"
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

variable "max_replicas" {
  description = "Cap while the memory autoscaling metric is investigated; the autoscaler recommended 2 machines while CPU was ~4% and memory ~55%."
  type        = number
  default     = 1
}

# Temporary pin of salesnest.org to the GCP LB IP so the voice agent reaches the GCP backend before DNS cutover. Remove at cutover.
variable "docker_extra_args" {
  description = "Extra flags appended to docker run on voice-agent VMs (see compute module)"
  type        = string
  default     = ""
}

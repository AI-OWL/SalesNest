variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region for the regional MIG, autoscaler, and health check"
  type        = string
}

variable "name" {
  description = "Base name for compute resources (MIG, template, service account)"
  type        = string
}

variable "machine_type" {
  description = "GCE machine type for instances in the MIG"
  type        = string
  default     = "e2-micro"
}

variable "disk_size_gb" {
  description = "Boot disk size in GB (Docker images can fill small volumes quickly)"
  type        = number
  default     = 20
}

variable "boot_image" {
  description = "GCE boot image (family or project/family). Debian 12 is required for Ops Agent memory metrics; COS is not supported by the Ops Agent."
  type        = string
  default     = "debian-cloud/debian-12"
}

variable "install_ops_agent" {
  description = "Install Google Cloud Ops Agent in the startup script (needed for memory-based autoscaling metrics)"
  type        = bool
  default     = true
}

variable "container_image" {
  description = "Full container image reference (e.g. us-east5-docker.pkg.dev/project/repo/frontend:tag)"
  type        = string
}

variable "container_port" {
  description = "Port the container listens on (published on the host for health checks)"
  type        = number
  default     = 3000
}

variable "health_check_path" {
  description = "HTTP path for the MIG auto-healing health check"
  type        = string
  default     = "/"
}

variable "min_replicas" {
  description = "Minimum number of instances in the regional MIG"
  type        = number
  default     = 1
}

variable "max_replicas" {
  description = "Maximum number of instances in the regional MIG"
  type        = number
  default     = 3
}

variable "cpu_target" {
  description = "Target average CPU utilization (0–1) for the autoscaler"
  type        = number
  default     = 0.70
}

variable "memory_target_percent" {
  description = "Target average memory utilization percent (0–100) via Ops Agent; null disables memory autoscaling"
  type        = number
  default     = null
  nullable    = true
}

variable "network" {
  description = "VPC network self link or name for instance templates"
  type        = string
}

variable "subnetwork" {
  description = "Subnetwork self link or name for instance templates"
  type        = string
}

variable "network_tags" {
  description = "Network tags applied to instances (must match VPC firewall target_tags)"
  type        = list(string)
  default     = []
}

variable "extra_startup_script" {
  description = "Extra startup script appended after container bootstrap (e.g. env setup)"
  type        = string
  default     = ""
}

variable "labels" {
  description = "Labels applied to supported compute resources"
  type        = map(string)
  default     = {}
}

variable "zones" {
  description = "Zones for regional MIG instance distribution (defaults to up to three UP zones in region)"
  type        = list(string)
  default     = null
  nullable    = true
}

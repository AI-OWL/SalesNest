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

variable "env_vars" {
  description = "Plain (non-secret) environment variables written to the container env-file at boot"
  type        = map(string)
  default     = {}
}

variable "secret_env" {
  description = "Secret Manager secrets as container env vars (key = env name, value = secret ID only; latest version is read at boot)"
  type        = map(string)
  default     = {}
}

variable "secret_project_id" {
  description = "GCP project ID for Secret Manager API calls; defaults to project_id when null"
  type        = string
  default     = null
  nullable    = true
}

variable "fail_on_missing_secret" {
  description = "When true, missing or empty secrets fail startup; when false, log a WARNING and continue (AWS voice-agent style)"
  type        = bool
  default     = false
}

variable "docker_extra_args" {
  description = "Extra arguments appended to docker run (e.g. --shm-size=256m or --init)"
  type        = string
  default     = ""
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

variable "health_check_initial_delay_sec" {
  description = "Seconds before MIG auto-healing applies the health check to new instances"
  type        = number
  default     = 300
}

variable "health_check_interval_sec" {
  description = "Seconds between regional health check probes for MIG auto-healing"
  type        = number
  default     = 10
}

variable "health_check_timeout_sec" {
  description = "Seconds to wait for a health check response before marking a probe failed (must be less than health_check_interval_sec)"
  type        = number
  default     = 5

  validation {
    condition     = var.health_check_timeout_sec < var.health_check_interval_sec
    error_message = "health_check_timeout_sec must be less than health_check_interval_sec."
  }
}

variable "health_check_healthy_threshold" {
  description = "Consecutive successful probes required before an instance is considered healthy"
  type        = number
  default     = 2
}

variable "health_check_unhealthy_threshold" {
  description = "Consecutive failed probes before auto-healing recreates the instance"
  type        = number
  default     = 3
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
  description = "Target average memory utilization percent (1–100) via Ops Agent; null disables memory autoscaling"
  type        = number
  default     = null
  nullable    = true

  validation {
    condition = (
      var.memory_target_percent == null
      || (var.memory_target_percent >= 1 && var.memory_target_percent <= 100)
    )
    error_message = "memory_target_percent must be null or between 1 and 100."
  }
}

variable "autoscaler_cooldown_sec" {
  description = "Seconds between autoscaler scaling actions; must cover instance boot time"
  type        = number
  default     = 300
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

variable "update_max_surge" {
  description = "Rolling update max_surge_fixed for the regional MIG; must be 0 or >= number of distribution_policy_zones. Prefer 0 when SSD quota cannot absorb surge VMs."
  type        = number
  default     = 3
}

variable "update_max_unavailable" {
  description = "Rolling update max_unavailable_fixed. Required when update_max_surge is 0 (regional MIGs need unavailable >= zone count)."
  type        = number
  default     = 0
}

variable "update_policy_type" {
  description = "MIG update_policy.type. OPPORTUNISTIC avoids automatic multi-VM replaces when the template changes; deploys should roll instances explicitly (see scripts/gcp/roll-backend-mig.sh)."
  type        = string
  default     = "PROACTIVE"

  validation {
    condition     = contains(["PROACTIVE", "OPPORTUNISTIC"], var.update_policy_type)
    error_message = "update_policy_type must be PROACTIVE or OPPORTUNISTIC."
  }
}

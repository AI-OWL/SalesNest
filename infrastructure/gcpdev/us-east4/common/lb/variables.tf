variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region (provider default; LB is global)"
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
  description = "GCS bucket for Terraform remote state (frontend/backend/voice-agent stacks)"
  type        = string
}

variable "domains" {
  description = "Certificate hostnames (primary + SANs), matching AWS dev ALB cert"
  type        = list(string)
  default     = ["salesnest.org", "www.salesnest.org"]
}

variable "api_path_pattern" {
  description = "Path pattern routed to the backend service"
  type        = string
  default     = "/api/*"
}

variable "backend_service_timeouts" {
  description = "Backend service timeout_sec per service"
  type        = map(number)
  default = {
    backend     = 600
    frontend    = 60
    voice_agent = 60
  }
}

variable "connection_draining_timeouts" {
  description = "connection_draining_timeout_sec per backend service"
  type        = map(number)
  default = {
    backend     = 600
    frontend    = 60
    voice_agent = 60
  }
}

variable "enable_logging" {
  description = "Enable load balancer backend logging"
  type        = bool
  default     = false
}

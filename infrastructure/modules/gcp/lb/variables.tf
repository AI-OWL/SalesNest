variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
}

variable "domains" {
  description = "Hostnames on the Certificate Manager managed certificate (primary + SANs)"
  type        = list(string)
}

variable "api_path_pattern" {
  description = "URL map path pattern routed to the backend service (e.g. /api/*)"
  type        = string
  default     = "/api/*"
}

variable "frontend_instance_group" {
  description = "Regional instance group URL (instanceGroups) for the frontend MIG"
  type        = string
}

variable "backend_instance_group" {
  description = "Regional instance group URL (instanceGroups) for the backend MIG"
  type        = string
}

variable "voice_agent_instance_group" {
  description = "Regional instance group URL (instanceGroups) for the voice-agent MIG"
  type        = string
}

variable "backend_service_timeouts" {
  description = "Backend service timeout_sec per service (SSE/long requests: backend often needs higher)"
  type        = map(number)
  default = {
    # Keep below statement_timeout × retries; 600s held sick VMs in the LB forever.
    backend     = 120
    frontend    = 60
    voice_agent = 60
  }
}

variable "connection_draining_timeouts" {
  description = "connection_draining_timeout_sec per backend service"
  type        = map(number)
  default = {
    # Long drain after unhealthy marked VMs kept serving 503s for 10 minutes.
    backend     = 60
    frontend    = 60
    voice_agent = 60
  }
}

variable "enable_logging" {
  description = "Enable backend service logging"
  type        = bool
  default     = false
}

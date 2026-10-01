variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region (provider default; Cloud DNS zone is global)"
  type        = string
  default     = "us-east4"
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

variable "dns_name" {
  description = "Public DNS zone name (FQDN with trailing dot)"
  type        = string
  default     = "salesnest.org."
}

variable "lb_ip" {
  description = "Global HTTPS load balancer IPv4 for apex and www A records (set in terraform.tfvars at cutover)"
  type        = string
  default     = null
  nullable    = true
}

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
  description = "Project name for resource naming and tags"
  type        = string
  default     = "salesnest"
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
  default     = "dev"
}

variable "subnet_cidr" {
  description = "CIDR block for the regional subnet"
  type        = string
  default     = "10.10.0.0/20"
}

variable "app_ports" {
  description = "TCP ports exposed to Google load balancer health check probes"
  type        = list(number)
  default     = [3000, 8000, 8080]
}

variable "app_instance_target_tags" {
  description = "Network tags on app VMs (must match the frontend compute module)"
  type        = list(string)
  default     = ["salesnest-frontend"]
}

# IAP tunnel debug ports (SSH + app listeners); narrow this list once debugging is done.
variable "iap_tunnel_ports" {
  description = "TCP ports reachable from IAP tunnel forwarding to tagged app VMs"
  type        = list(string)
  default     = ["22", "3000", "8000", "8080"]
}

variable "enable_nat" {
  description = "Create Cloud NAT for outbound internet from the subnet"
  type        = bool
  default     = true
}

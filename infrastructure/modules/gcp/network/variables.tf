variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "name" {
  description = "Base name for the VPC and related resources"
  type        = string
}

variable "region" {
  description = "GCP region for the regional subnet, Cloud Router, and NAT"
  type        = string
}

variable "subnet_cidr" {
  description = "CIDR block for the regional subnet"
  type        = string
}

variable "app_ports" {
  description = "TCP ports on app instances that Google load balancer health checks may probe"
  type        = list(number)
  default     = [3000]
}

variable "app_instance_target_tags" {
  description = "Network tags on compute instances that receive health-check and app ingress firewall rules"
  type        = list(string)
  default     = ["salesnest-app"]
}

variable "iap_tunnel_ports" {
  description = "TCP ports allowed from the IAP tunnel source range (35.235.240.0/20) to tagged app instances"
  type        = list(string)
  default     = ["22"]
}

variable "enable_nat" {
  description = "Create Cloud Router and Cloud NAT for outbound internet from the subnet"
  type        = bool
  default     = false
}

variable "labels" {
  description = "Labels applied to supported network resources"
  type        = map(string)
  default     = {}
}

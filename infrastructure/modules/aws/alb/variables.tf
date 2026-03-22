variable "vpc_id" {
  description = "VPC ID where the ALB and target groups live"
  type        = string
}

variable "public_subnet_ids" {
  description = "Public subnet IDs for the ALB (at least two across AZs recommended)"
  type        = list(string)
}

variable "alb_security_group_id" {
  description = "Security group ID for the ALB"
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

variable "backend_port" {
  description = "Port the backend app listens on"
  type        = number
  default     = 8000
}

variable "frontend_port" {
  description = "Port the frontend app listens on"
  type        = number
  default     = 3000
}

variable "backend_instance_ids" {
  description = "EC2 instance IDs to register with the backend target group"
  type        = list(string)
}

variable "frontend_instance_ids" {
  description = "EC2 instance IDs to register with the frontend target group"
  type        = list(string)
}

variable "api_path_pattern" {
  description = "Path pattern for routing to backend (e.g. /api/*)"
  type        = string
  default     = "/api/*"
}

# --- HTTPS (TLS termination at ALB) ---

variable "enable_https" {
  description = "If true, add HTTPS listener on 443 and redirect HTTP→HTTPS (requires a certificate ARN or managed ACM)"
  type        = bool
  default     = false
}

variable "acm_certificate_arn" {
  description = "Existing ACM certificate ARN in the same region as the ALB (us-east-2). Use when not using create_managed_certificate."
  type        = string
  default     = ""
}

variable "create_managed_certificate" {
  description = "If true, request ACM cert + DNS validation records in route53_zone_id (same account). Requires enable_https, certificate_domain_name, route53_zone_id."
  type        = bool
  default     = false
}

variable "certificate_domain_name" {
  description = "Primary name on ACM cert (e.g. salesnest.org)"
  type        = string
  default     = ""
}

variable "certificate_subject_alternative_names" {
  description = "Extra SANs (e.g. [\"www.salesnest.org\"])"
  type        = list(string)
  default     = []
}

variable "route53_zone_id" {
  description = "Public hosted zone ID for ACM DNS validation (required if create_managed_certificate is true)"
  type        = string
  default     = ""
}

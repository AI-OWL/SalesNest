variable "domain" {
  description = "Root domain name for the hosted zone (e.g. salesnest.com)"
  type        = string
}

variable "alb_dns_name" {
  description = "DNS name of the ALB (for alias record target)"
  type        = string
}

variable "alb_zone_id" {
  description = "Route53 zone ID of the ALB (for alias record)"
  type        = string
}

variable "record_name" {
  description = "Subdomain or apex for the A record (e.g. app for app.domain.com, or \"\" for apex)"
  type        = string
  default     = "app"
}

variable "project_name" {
  description = "Project name for resource naming"
  type        = string
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
}

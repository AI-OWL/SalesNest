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

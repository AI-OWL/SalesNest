variable "vpc_id" {
  description = "VPC ID where security groups will be created"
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

variable "allowed_ingress_cidrs" {
  description = "CIDR blocks allowed to access ALB/backend (e.g. [\"0.0.0.0/0\"] for public)"
  type        = list(string)
  default     = ["0.0.0.0/0"]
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

variable "use_alb" {
  description = "If false, allow direct access to backend/frontend ports from allowed_ingress_cidrs (minimal cost, no ALB)"
  type        = bool
  default     = true
}

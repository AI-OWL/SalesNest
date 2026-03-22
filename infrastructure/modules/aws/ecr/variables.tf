variable "project_name" {
  description = "Project name for repository naming"
  type        = string
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
}

variable "repository_name" {
  description = "ECR repository name (e.g. backend, frontend)"
  type        = string
}

variable "image_retention_count" {
  description = "Number of images to retain (lifecycle policy)"
  type        = number
  default     = 10
}

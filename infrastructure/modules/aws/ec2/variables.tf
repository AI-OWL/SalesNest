variable "project_name" {
  description = "Project name for resource naming"
  type        = string
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
}

variable "service_name" {
  description = "Service name (e.g. backend, frontend)"
  type        = string
}

variable "instance_type" {
  description = "EC2 instance type"
  type        = string
  default     = "t3.micro"
}

variable "subnet_id" {
  description = "Subnet ID to launch the instance in"
  type        = string
}

variable "security_group_ids" {
  description = "List of security group IDs"
  type        = list(string)
}

variable "ecr_repository_url" {
  description = "ECR repository URL (without tag) for the container image"
  type        = string
}

variable "container_image_tag" {
  description = "Container image tag to run (e.g. latest, sha-abc123)"
  type        = string
  default     = "latest"
}

variable "container_port" {
  description = "Port the container listens on"
  type        = number
  default     = 8000
}

variable "key_name" {
  description = "SSH key pair name (optional)"
  type        = string
  default     = null
}

variable "associate_public_ip" {
  description = "Associate a public IP (use true for public subnet when not using ALB)"
  type        = bool
  default     = true
}

variable "aws_region" {
  description = "AWS region (for ECR login)"
  type        = string
}

variable "user_data_extra" {
  description = "Extra user data script to append (e.g. env vars)"
  type        = string
  default     = ""
}

variable "root_volume_size_gb" {
  description = "Root EBS volume size in GB (Docker images can fill small volumes quickly)"
  type        = number
  default     = 20
}

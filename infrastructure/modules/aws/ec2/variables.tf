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

variable "subnet_ids" {
  description = "Subnet IDs the Auto Scaling Group spreads instances across"
  type        = list(string)
}

variable "min_size" {
  description = "Minimum number of instances in the Auto Scaling Group"
  type        = number
  default     = 1
}

variable "max_size" {
  description = "Maximum number of instances in the Auto Scaling Group"
  type        = number
  default     = 3
}

variable "desired_capacity" {
  description = "Desired number of instances in the Auto Scaling Group"
  type        = number
  default     = 1
}

# Switch to "ELB" once the ASG is attached to an ALB target group.
variable "health_check_type" {
  description = "ASG health check type (EC2 or ELB)"
  type        = string
  default     = "EC2"
}

# Populated once the ALB target group exists.
variable "target_group_arns" {
  description = "ALB target group ARNs to attach to the Auto Scaling Group"
  type        = list(string)
  default     = []
}

variable "target_cpu_utilization" {
  description = "Target average CPU utilization percentage for the Auto Scaling Group's scaling policy."
  type        = number
  default     = 70
}

variable "target_memory_utilization" {
  description = "Target average memory utilization percentage for the Auto Scaling Group's scaling policy."
  type        = number
  default     = 75
}

variable "security_group_ids" {
  description = "List of security group IDs"
  type        = list(string)
}

variable "ecr_repository_url" {
  description = "ECR repository URL (without tag). Ignored when container_image_uri is set."
  type        = string
  default     = ""
}

variable "container_image_tag" {
  description = "Container image tag to run (e.g. latest, sha-abc123)"
  type        = string
  default     = "latest"
}

variable "container_image_uri" {
  description = "Full image URI (e.g. ghcr.io/org/img:tag). When set, overrides ecr_repository_url:tag."
  type        = string
  default     = ""
}

variable "ecr_login" {
  description = "Run aws ecr get-login-password in user_data. Set false for public GHCR images."
  type        = bool
  default     = true
}

variable "container_port" {
  description = "Port the container listens on (ignored when expose_container_port = false)"
  type        = number
  default     = 8000
}

variable "expose_container_port" {
  description = "Publish container_port on the host (-p). Set false for outbound-only workers (e.g. voice agent)."
  type        = bool
  default     = true
}

variable "container_name" {
  description = "Docker container name (defaults to service_name)"
  type        = string
  default     = ""
}

variable "container_run_options" {
  description = "Extra docker run flags (e.g. --env-file, --add-host)"
  type        = string
  default     = ""
}

variable "container_command" {
  description = "Optional command appended after the image (e.g. python -m app.features.course_video.worker). Empty = image default CMD."
  type        = string
  default     = ""
}

variable "instance_display_name" {
  description = "EC2 Name tag override (defaults to project-environment-service)"
  type        = string
  default     = ""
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

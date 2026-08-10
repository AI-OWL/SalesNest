variable "aws_region" {
  type    = string
  default = "us-east-2"
}

variable "project_name" {
  type    = string
  default = "salesnest"
}

variable "environment" {
  type    = string
  default = "dev"
}

variable "state_bucket_name" {
  type    = string
  default = "acme-salesnest-terraform-state-123456789012"
}

variable "instance_type" {
  type        = string
  default     = "t3.small"
  description = "Match LiveKit voice-agent (t3.small). Swap is enabled for the 5GB CPU image."
}

variable "kokoro_port" {
  type    = number
  default = 8880
}

variable "kokoro_image" {
  type    = string
  default = "ghcr.io/remsky/kokoro-fastapi-cpu:latest"
}

variable "root_volume_size_gb" {
  type    = number
  default = 60
}

variable "key_name" {
  type    = string
  default = null
}

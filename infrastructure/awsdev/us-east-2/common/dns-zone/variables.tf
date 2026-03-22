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
  type        = string
  default     = ""
  description = "Optional note only; configure the real bucket in backend.hcl for terraform init"
}

variable "domain" {
  type        = string
  description = "Root domain, e.g. salesnest.org"
}

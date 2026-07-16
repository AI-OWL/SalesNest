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
  description = "Backend runs Playwright/Chromium in Docker; t3.micro (1 GiB) OOMs on reboot."
}
variable "container_image_tag" {
  type    = string
  default = "latest"
}
variable "key_name" {
  type    = string
  default = null
}

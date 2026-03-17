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
  default = "acme-salesnest-terraform-state-123456789012" # override via -var or terraform.tfvars if different
}
variable "domain" {
  type        = string
  description = "Root domain for hosted zone (e.g. salesnest.com)"
}
variable "record_name" {
  type        = string
  default     = "app"
  description = "Subdomain for app (e.g. app -> app.domain.com)"
}

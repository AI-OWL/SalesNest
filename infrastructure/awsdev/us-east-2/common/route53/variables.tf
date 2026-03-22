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
  description = "Root domain (must match dns-zone stack domain, e.g. salesnest.org)"
}
variable "record_name" {
  type        = string
  default     = ""
  description = "Subdomain label; empty = apex (https://salesnest.org). Use \"www\" for www.salesnest.org"
}

variable "create_www_alias" {
  type        = bool
  default     = true
  description = "Also create www.<domain> → ALB (set false if record_name is already \"www\" or you do not use www)"
}

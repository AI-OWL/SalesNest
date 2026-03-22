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

variable "enable_https" {
  type        = bool
  description = "Terminate TLS on the ALB (443) and redirect HTTP→HTTPS"
  default     = true
}

variable "acm_certificate_arn" {
  type        = string
  description = "Use an existing ACM cert in this region instead of create_managed_certificate"
  default     = ""
}

variable "create_managed_certificate" {
  type        = bool
  description = "Request ACM certificate + DNS validation in the hosted zone from dns-zone stack"
  default     = true
}

variable "certificate_domain_name" {
  type        = string
  description = "Primary hostname on the certificate (e.g. salesnest.org)"
  default     = "salesnest.org"
}

variable "certificate_subject_alternative_names" {
  type        = list(string)
  description = "Extra names on the cert (e.g. www.salesnest.org)"
  default     = ["www.salesnest.org"]
}

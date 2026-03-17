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
variable "use_alb" {
  type    = bool
  default = true
}
variable "allowed_ingress_cidrs" {
  type    = list(string)
  default = ["0.0.0.0/0"]
}
variable "state_bucket_name" {
  type    = string
  default = "acme-salesnest-terraform-state-123456789012" # override via -var or terraform.tfvars if different
}

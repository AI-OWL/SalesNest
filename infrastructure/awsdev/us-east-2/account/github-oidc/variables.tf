variable "aws_region" {
  type    = string
  default = "us-east-2"
}
variable "github_org" {
  type        = string
  description = "GitHub organization or username (e.g. my-org)"
}
variable "github_repo" {
  type        = string
  description = "GitHub repository name (e.g. SalesNest)"
}
variable "allowed_branches" {
  type        = list(string)
  default     = ["refs/heads/main"]
  description = "Branches that can assume the role (e.g. refs/heads/main)"
}
variable "ecr_backend_repo_name" {
  type        = string
  default     = "salesnest-dev-backend"
  description = "ECR repository name for backend (must match ECR stack)"
}
variable "ecr_frontend_repo_name" {
  type        = string
  default     = "salesnest-dev-frontend"
  description = "ECR repository name for frontend (must match ECR stack)"
}

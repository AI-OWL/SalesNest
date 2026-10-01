variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "project_name" {
  description = "Project name prefix for secret_id (matches compute stack secret_env)"
  type        = string
}

variable "environment" {
  description = "Environment prefix for secret_id (e.g. dev, prod)"
  type        = string
}

variable "secret_names" {
  description = "Logical secret names (e.g. OPENAI_API_KEY); secret_id becomes project_name-environment-NAME"
  type        = list(string)
}

variable "replication_automatic" {
  description = "When true, use automatic replication; when false, use user_managed in replication_locations"
  type        = bool
  default     = true
}

variable "replication_locations" {
  description = "Regions for user-managed replication when replication_automatic is false"
  type        = list(string)
  default     = []
}

variable "labels" {
  description = "Labels applied to each secret"
  type        = map(string)
  default     = {}
}

variable "aws_region" {
  description = "AWS region for the state bucket and lock table"
  type        = string
  default     = "us-east-2"
}

variable "state_bucket_name" {
  description = "Globally unique S3 bucket name for Terraform state"
  type        = string

  validation {
    condition     = length(var.state_bucket_name) >= 3
    error_message = "state_bucket_name must be set and at least 3 characters (globally unique S3 bucket name)."
  }
}

variable "lock_table_name" {
  description = "DynamoDB table name for state locking"
  type        = string
  default     = "salesnest-terraform-locks"

  validation {
    condition     = length(var.lock_table_name) >= 3 && can(regex("^[a-zA-Z0-9_.-]+$", var.lock_table_name))
    error_message = "lock_table_name must be at least 3 characters and only [a-zA-Z0-9_.-] (same rules as DynamoDB table names). Do not set it to empty."
  }
}

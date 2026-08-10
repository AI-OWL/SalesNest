variable "project_name" {
  type = string
}

variable "environment" {
  type = string
}

variable "aws_region" {
  type    = string
  default = ""
}

variable "bucket_name" {
  type        = string
  default     = ""
  description = "Optional explicit S3 bucket name (must be globally unique). Empty → auto-named."
}

variable "cloudfront_price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "sqs_visibility_timeout_seconds" {
  type        = number
  default     = 900
  description = "Must exceed worst-case Remotion/ffmpeg render time."
}

variable "sqs_max_receive_count" {
  type    = number
  default = 3
}

variable "secret_recovery_window_days" {
  type    = number
  default = 7
}

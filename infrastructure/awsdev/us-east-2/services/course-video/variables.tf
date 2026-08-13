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

variable "bucket_name" {
  type        = string
  default     = ""
  description = "Optional explicit media bucket name. Empty → salesnest-dev-course-video-<account>"
}

variable "cloudfront_price_class" {
  type    = string
  default = "PriceClass_100"
}

variable "sqs_visibility_timeout_seconds" {
  type    = number
  default = 900
}

variable "enable_worker_ec2" {
  type        = bool
  default     = true
  description = "Launch a dedicated CPU box that runs the course-video SQS worker"
}

variable "attach_worker_policy_to_backend" {
  type        = bool
  default     = true
  description = "Also let the backend role consume the queue (handy for single-box / SSM debug)"
}

variable "worker_instance_type" {
  type    = string
  default = "t3.large"
}

variable "worker_container_image_tag" {
  type        = string
  default     = "course-video-worker"
<<<<<<< Updated upstream
  description = "ECR tag for the dedicated WhisperX worker image (not the API :latest tag)"
=======
  description = "ECR tag on the backend repo. Must be the worker image, not API :latest."
>>>>>>> Stashed changes
}

variable "worker_desired_capacity" {
  type    = number
  default = 1
}

variable "worker_max_size" {
  type    = number
  default = 2
}

variable "key_name" {
  type    = string
  default = null
}

variable "wire_kokoro_url" {
  type        = bool
  default     = false
  description = "When true, read kokoro-tts remote state and append COURSE_VIDEO_KOKORO_URL to env_snippet"
}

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
  description = "Size for concurrent LiveKit STT/LLM/TTS jobs. t3.xlarge ≈ 4 concurrent; use 2 hosts for ~8 users."
  default     = "t3.xlarge"
}
variable "instance_count" {
  type        = number
  description = "Number of voice-agent EC2 workers (same LIVEKIT_AGENT_NAME). LiveKit load-balances jobs across them."
  default     = 2
}
variable "container_image_tag" {
  type    = string
  default = "latest"
}
variable "key_name" {
  type    = string
  default = null
}

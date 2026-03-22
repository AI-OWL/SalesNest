variable "zone_id" {
  description = "Existing public hosted zone ID"
  type        = string
}

variable "domain" {
  description = "Root domain (must match hosted zone name, without trailing dot)"
  type        = string
}

variable "record_name" {
  description = "Subdomain label; empty string = apex (salesnest.org)"
  type        = string
  default     = ""
}

variable "alb_dns_name" {
  type = string
}

variable "alb_zone_id" {
  type = string
}

variable "project_id" {
  description = "GCP project ID"
  type        = string
}

variable "region" {
  description = "GCP region (provider default; secrets use automatic replication unless overridden in module)"
  type        = string
  default     = "us-east5"
}

variable "project_name" {
  description = "Project name for resource naming and tags"
  type        = string
  default     = "salesnest"
}

variable "environment" {
  description = "Environment (e.g. dev, prod)"
  type        = string
  default     = "dev"
}

variable "secret_names" {
  description = "Logical env var names for Secret Manager containers (secret_id = project_name-environment-NAME)"
  type        = list(string)
  default = [
    "SUPABASE_ANON_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_JWT_SECRET",
    "DIRECT_URL",
    "OPENAI_API_KEY",
    "GEMINI_API_KEY",
    "PERPLEXITY_API_KEY",
    "SERPER_API_KEY",
    "ZENSERP_API_KEY",
    "BRAVE_API_KEY",
    "CREDENTIALS_ENCRYPTION_KEY",
    "HUBSPOT_CLIENT_SECRET",
    "SALESFORCE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "FIREBASE_WEB_API_KEY",
    "LIVEKIT_API_KEY",
    "LIVEKIT_API_SECRET",
    "VOICE_AGENT_INTERNAL_SECRET",
    "DEEPGRAM_API_KEY",
  ]
}

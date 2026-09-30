terraform {
  backend "gcs" {
    prefix = "gcpdev/us-east4/services/voice-agent"
    # bucket comes from backend.hcl (copy backend.hcl.example)
  }
}

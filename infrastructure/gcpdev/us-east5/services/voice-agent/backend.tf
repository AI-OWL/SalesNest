terraform {
  backend "gcs" {
    prefix = "gcpdev/us-east5/services/voice-agent"
    # bucket comes from backend.hcl (copy backend.hcl.example)
  }
}

terraform {
  backend "gcs" {
    prefix = "gcpdev/us-east5/services/backend"
    # bucket comes from backend.hcl (copy backend.hcl.example)
  }
}

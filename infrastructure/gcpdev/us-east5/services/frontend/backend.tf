terraform {
  backend "gcs" {
    prefix = "gcpdev/us-east5/services/frontend"
    # bucket comes from backend.hcl (copy backend.hcl.example)
  }
}

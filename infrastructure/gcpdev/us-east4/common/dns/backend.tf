# ------------------------------------------------------------------------------
# Remote state: create GCS bucket first, then: terraform init -backend-config=backend.hcl
# ------------------------------------------------------------------------------

terraform {
  backend "gcs" {
    prefix = "gcpdev/us-east4/common/dns"
    # bucket comes from backend.hcl (copy backend.hcl.example)
  }
}

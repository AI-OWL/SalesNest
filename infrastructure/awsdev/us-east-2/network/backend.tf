# ------------------------------------------------------------------------------
# Remote state: run bootstrap first, then: terraform init -backend-config=backend.hcl
# ------------------------------------------------------------------------------

terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/network/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
    # bucket and dynamodb_table come from backend.hcl (copy backend.hcl.example)
  }
}

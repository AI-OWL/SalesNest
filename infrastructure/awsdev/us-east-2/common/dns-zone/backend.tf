# Remote state: run bootstrap first, then: cp backend.hcl.example backend.hcl && terraform init -backend-config=backend.hcl
terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/common/dns-zone/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
    # bucket and dynamodb_table come from backend.hcl
  }
}

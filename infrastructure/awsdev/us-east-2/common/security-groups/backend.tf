terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/common/security-groups/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

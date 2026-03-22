terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/services/frontend/ecr/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

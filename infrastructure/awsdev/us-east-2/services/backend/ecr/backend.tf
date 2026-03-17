terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/services/backend/ecr/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

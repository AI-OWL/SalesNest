terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/services/frontend/ec2/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

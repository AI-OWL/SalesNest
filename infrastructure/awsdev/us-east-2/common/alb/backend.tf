terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/common/alb/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

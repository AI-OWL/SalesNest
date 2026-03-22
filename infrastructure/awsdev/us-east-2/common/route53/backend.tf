terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/common/route53/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

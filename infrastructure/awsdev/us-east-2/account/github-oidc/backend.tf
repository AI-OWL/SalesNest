terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/account/github-oidc/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

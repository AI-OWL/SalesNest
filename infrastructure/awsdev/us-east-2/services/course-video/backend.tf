terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/services/course-video/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

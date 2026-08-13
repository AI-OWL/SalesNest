terraform {
  backend "s3" {
    key     = "awsdev/us-east-2/services/kokoro-tts/terraform.tfstate"
    region  = "us-east-2"
    encrypt = true
  }
}

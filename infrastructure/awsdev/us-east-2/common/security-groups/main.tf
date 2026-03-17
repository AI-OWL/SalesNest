data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/network/terraform.tfstate"
    region = var.aws_region
  }
}

module "security" {
  source = "../../../../modules/aws/security"

  vpc_id                  = data.terraform_remote_state.network.outputs.vpc_id
  project_name            = var.project_name
  environment             = var.environment
  allowed_ingress_cidrs   = var.allowed_ingress_cidrs
  use_alb                 = var.use_alb
  backend_port            = 8000
  frontend_port           = 3000
}

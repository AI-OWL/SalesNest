data "terraform_remote_state" "network" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/network/terraform.tfstate"
    region = var.aws_region
  }
}

data "terraform_remote_state" "security" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/common/security-groups/terraform.tfstate"
    region = var.aws_region
  }
}

data "terraform_remote_state" "backend_ec2" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/services/backend/ec2/terraform.tfstate"
    region = var.aws_region
  }
}

data "terraform_remote_state" "frontend_ec2" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/services/frontend/ec2/terraform.tfstate"
    region = var.aws_region
  }
}

module "alb" {
  source = "../../../../modules/aws/alb"

  vpc_id                  = data.terraform_remote_state.network.outputs.vpc_id
  public_subnet_ids       = data.terraform_remote_state.network.outputs.public_subnet_ids
  alb_security_group_id   = data.terraform_remote_state.security.outputs.alb_sg_id
  project_name            = var.project_name
  environment             = var.environment
  backend_port            = 8000
  frontend_port           = 3000
  backend_instance_ids    = [data.terraform_remote_state.backend_ec2.outputs.instance_id]
  frontend_instance_ids   = [data.terraform_remote_state.frontend_ec2.outputs.instance_id]
  api_path_pattern        = "/api/*"
}

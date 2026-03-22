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

# Hosted zone must exist before ACM DNS validation in the ALB module
data "terraform_remote_state" "dns_zone" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/common/dns-zone/terraform.tfstate"
    region = var.aws_region
  }
}

module "alb" {
  source = "../../../../modules/aws/alb"

  vpc_id                = data.terraform_remote_state.network.outputs.vpc_id
  public_subnet_ids     = data.terraform_remote_state.network.outputs.public_subnet_ids
  alb_security_group_id = data.terraform_remote_state.security.outputs.alb_sg_id
  project_name          = var.project_name
  environment           = var.environment
  backend_port          = 8000
  frontend_port         = 3000
  backend_instance_ids  = [data.terraform_remote_state.backend_ec2.outputs.instance_id]
  frontend_instance_ids = [data.terraform_remote_state.frontend_ec2.outputs.instance_id]
  api_path_pattern      = "/api/*"

  # https://salesnest.org — TLS at ALB; API stays on same host at /api/*
  enable_https                          = var.enable_https
  acm_certificate_arn                   = var.acm_certificate_arn
  create_managed_certificate            = var.create_managed_certificate
  certificate_domain_name               = var.certificate_domain_name
  certificate_subject_alternative_names = var.certificate_subject_alternative_names
  route53_zone_id                       = data.terraform_remote_state.dns_zone.outputs.zone_id
}

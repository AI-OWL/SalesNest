data "terraform_remote_state" "alb" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/common/alb/terraform.tfstate"
    region = var.aws_region
  }
}

module "route53" {
  source = "../../../../modules/aws/route53"

  domain        = var.domain
  alb_dns_name  = data.terraform_remote_state.alb.outputs.alb_dns_name
  alb_zone_id   = data.terraform_remote_state.alb.outputs.alb_zone_id
  record_name   = var.record_name
  project_name  = var.project_name
  environment   = var.environment
}

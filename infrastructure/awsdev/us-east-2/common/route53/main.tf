# ------------------------------------------------------------------------------
# Alias record: apex or subdomain → ALB (hosted zone lives in dns-zone stack)
# Apply after: dns-zone + ALB
# ------------------------------------------------------------------------------

data "terraform_remote_state" "dns_zone" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/common/dns-zone/terraform.tfstate"
    region = var.aws_region
  }
}

data "terraform_remote_state" "alb" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/common/alb/terraform.tfstate"
    region = var.aws_region
  }
}

module "app_alias" {
  source = "../../../../modules/aws/route53-alb-alias"

  zone_id      = data.terraform_remote_state.dns_zone.outputs.zone_id
  domain       = var.domain
  record_name  = var.record_name
  alb_dns_name = data.terraform_remote_state.alb.outputs.alb_dns_name
  alb_zone_id  = data.terraform_remote_state.alb.outputs.alb_zone_id
}

# Optional second record when apex is primary but cert also covers www.*
module "www_alias" {
  count  = var.create_www_alias && var.record_name != "www" ? 1 : 0
  source = "../../../../modules/aws/route53-alb-alias"

  zone_id      = data.terraform_remote_state.dns_zone.outputs.zone_id
  domain       = var.domain
  record_name  = "www"
  alb_dns_name = data.terraform_remote_state.alb.outputs.alb_dns_name
  alb_zone_id  = data.terraform_remote_state.alb.outputs.alb_zone_id
}

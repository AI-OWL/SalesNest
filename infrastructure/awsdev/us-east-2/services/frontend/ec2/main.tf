data "terraform_remote_state" "network" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/network/terraform.tfstate", region = var.aws_region }
}
data "terraform_remote_state" "security" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/common/security-groups/terraform.tfstate", region = var.aws_region }
}
data "terraform_remote_state" "ecr" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/services/frontend/ecr/terraform.tfstate", region = var.aws_region }
}
data "terraform_remote_state" "alb" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/common/alb/terraform.tfstate", region = var.aws_region }
}

module "frontend" {
  source = "../../../../../modules/aws/ec2"

  project_name        = var.project_name
  environment         = var.environment
  service_name        = "frontend"
  instance_type       = var.instance_type
  subnet_ids          = data.terraform_remote_state.network.outputs.public_subnet_ids
  security_group_ids  = [data.terraform_remote_state.security.outputs.frontend_sg_id]
  ecr_repository_url  = data.terraform_remote_state.ecr.outputs.repository_url
  container_image_tag = var.container_image_tag
  container_port      = 3000
  key_name            = var.key_name
  associate_public_ip = true
  aws_region          = var.aws_region
  target_group_arns   = [data.terraform_remote_state.alb.outputs.frontend_target_group_arn]
  health_check_type   = "ELB"
}

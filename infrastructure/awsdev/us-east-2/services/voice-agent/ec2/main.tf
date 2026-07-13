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
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/services/voice-agent/ecr/terraform.tfstate", region = var.aws_region }
}
data "terraform_remote_state" "backend_ec2" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/services/backend/ec2/terraform.tfstate", region = var.aws_region }
}

module "voice_agent" {
  source = "../../../../../modules/aws/ec2"

  project_name           = var.project_name
  environment            = var.environment
  service_name           = "voice-agent"
  instance_display_name  = "salesnest-voice-agent"
  container_name         = "salesnest-voice-agent"
  instance_type          = var.instance_type
  subnet_id              = data.terraform_remote_state.network.outputs.public_subnet_ids[0]
  security_group_ids     = [data.terraform_remote_state.security.outputs.voice_agent_sg_id]
  ecr_repository_url     = data.terraform_remote_state.ecr.outputs.repository_url
  container_image_tag    = var.container_image_tag
  expose_container_port  = false
  container_run_options  = "--env-file /opt/salesnest/voice-agent.env"
  key_name               = var.key_name
  associate_public_ip    = true
  aws_region             = var.aws_region
  root_volume_size_gb    = 40

  user_data_extra = <<-EOT
mkdir -p /opt/salesnest
touch /opt/salesnest/voice-agent.env
chmod 600 /opt/salesnest/voice-agent.env
echo "SALESNEST_API_URL=http://${data.terraform_remote_state.backend_ec2.outputs.private_ip}:8000" >> /opt/salesnest/voice-agent.env
EOT
}

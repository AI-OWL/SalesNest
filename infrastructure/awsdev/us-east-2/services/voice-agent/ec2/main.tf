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
data "terraform_remote_state" "alb" {
  backend = "s3"
  config  = { bucket = var.state_bucket_name, key = "awsdev/us-east-2/common/alb/terraform.tfstate", region = var.aws_region }
}

module "voice_agent" {
  source = "../../../../../modules/aws/ec2"

  project_name           = var.project_name
  environment            = var.environment
  service_name           = "voice-agent"
  instance_display_name  = "salesnest-voice-agent"
  container_name         = "salesnest-voice-agent"
  instance_type          = var.instance_type
  subnet_ids             = data.terraform_remote_state.network.outputs.public_subnet_ids
  security_group_ids     = [data.terraform_remote_state.security.outputs.voice_agent_sg_id]
  ecr_repository_url     = data.terraform_remote_state.ecr.outputs.repository_url
  container_image_tag    = var.container_image_tag
  expose_container_port  = true
  container_port         = 8080
  container_run_options  = "--env-file /opt/salesnest/voice-agent.env"
  key_name               = var.key_name
  associate_public_ip    = true
  aws_region             = var.aws_region
  root_volume_size_gb    = 40
  target_group_arns      = [data.terraform_remote_state.alb.outputs.voice_agent_target_group_arn]
  health_check_type      = "ELB"

  user_data_extra = <<-EOT
mkdir -p /opt/salesnest
touch /opt/salesnest/voice-agent.env
chmod 600 /opt/salesnest/voice-agent.env
echo "SALESNEST_API_URL=http://${data.terraform_remote_state.alb.outputs.alb_dns_name}" >> /opt/salesnest/voice-agent.env
for NAME in LIVEKIT_URL LIVEKIT_API_KEY LIVEKIT_API_SECRET LIVEKIT_AGENT_NAME VOICE_AGENT_INTERNAL_SECRET OPENAI_API_KEY DEEPGRAM_API_KEY; do
  VAL=$(aws ssm get-parameter --name "/salesnest/${var.environment}/voice-agent/$NAME" --with-decryption --region ${var.aws_region} --query 'Parameter.Value' --output text 2>/dev/null || true)
  if [ -n "$VAL" ] && [ "$VAL" != "None" ]; then
    echo "$NAME=$VAL" >> /opt/salesnest/voice-agent.env
  else
    echo "[user-data] warning: SSM parameter /salesnest/${var.environment}/voice-agent/$NAME missing or empty" || true
  fi
done
EOT
}

resource "aws_iam_role_policy" "voice_agent_ssm_params" {
  name = "salesnest-${var.environment}-voice-agent-ssm-params"
  role = module.voice_agent.iam_role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect   = "Allow"
        Action   = ["ssm:GetParameter"]
        Resource = "arn:aws:ssm:${var.aws_region}:*:parameter/salesnest/${var.environment}/voice-agent/*"
      }
    ]
  })
}

# NOTE: voice-agent/ecr remote state only outputs repository_url + repository_name
# (module has repository_arn, but the stack does not re-export it). ARN is built from those.
resource "aws_iam_role_policy" "voice_agent_ecr_push" {
  name = "salesnest-${var.environment}-voice-agent-ecr-push"
  role = module.voice_agent.iam_role_name

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Effect = "Allow"
        Action = [
          "ecr:InitiateLayerUpload",
          "ecr:UploadLayerPart",
          "ecr:CompleteLayerUpload",
          "ecr:PutImage",
        ]
        Resource = "arn:aws:ecr:${var.aws_region}:${split(".", data.terraform_remote_state.ecr.outputs.repository_url)[0]}:repository/${data.terraform_remote_state.ecr.outputs.repository_name}"
      }
    ]
  })
}

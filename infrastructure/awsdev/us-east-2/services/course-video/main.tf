# ------------------------------------------------------------------------------
# awsdev course-video stack
# S3 + CloudFront (signed) + SQS → attach IAM to backend; optional render worker EC2
# ------------------------------------------------------------------------------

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

data "terraform_remote_state" "backend_ecr" {
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/services/backend/ecr/terraform.tfstate"
    region = var.aws_region
  }
}

# Optional: stable Kokoro URL from sibling stack (after kokoro-tts apply)
data "terraform_remote_state" "kokoro_tts" {
  count   = var.wire_kokoro_url ? 1 : 0
  backend = "s3"
  config = {
    bucket = var.state_bucket_name
    key    = "awsdev/us-east-2/services/kokoro-tts/terraform.tfstate"
    region = var.aws_region
  }
}

locals {
  kokoro_base_url = var.wire_kokoro_url ? try(data.terraform_remote_state.kokoro_tts[0].outputs.kokoro_base_url, "") : ""
  kokoro_env_lines = local.kokoro_base_url != "" ? "COURSE_VIDEO_KOKORO_URL=${local.kokoro_base_url}\nCOURSE_VIDEO_KOKORO_VOICE=af_heart\nCOURSE_VIDEO_KOKORO_TIMEOUT_SECONDS=120\n" : ""
}

module "course_video" {
  source = "../../../../modules/aws/course-video"

  project_name                   = var.project_name
  environment                    = var.environment
  aws_region                     = var.aws_region
  bucket_name                    = var.bucket_name
  cloudfront_price_class         = var.cloudfront_price_class
  sqs_visibility_timeout_seconds = var.sqs_visibility_timeout_seconds
}

# API (backend EC2 role) can enqueue jobs + upload MP4s + read signing secret
resource "aws_iam_role_policy_attachment" "backend_api" {
  role       = data.terraform_remote_state.backend_ec2.outputs.iam_role_name
  policy_arn = module.course_video.api_policy_arn
}

# --- Optional dedicated render worker (CPU box) --------------------------------

resource "aws_security_group" "worker" {
  count       = var.enable_worker_ec2 ? 1 : 0
  name_prefix = "${var.project_name}-${var.environment}-course-video-worker-"
  description = "Course video Remotion/ffmpeg worker - egress only + SSM"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${var.project_name}-${var.environment}-course-video-worker"
    Project     = var.project_name
    Environment = var.environment
    Service     = "course-video"
  }

  lifecycle {
    create_before_destroy = true
  }
}

module "worker" {
  count  = var.enable_worker_ec2 ? 1 : 0
  source = "../../../../modules/aws/ec2"

  project_name          = var.project_name
  environment           = var.environment
  service_name          = "course-video-worker"
  instance_display_name = "salesnest-course-video-worker"
  container_name        = "course-video-worker"
  instance_type         = var.worker_instance_type
  subnet_ids            = data.terraform_remote_state.network.outputs.public_subnet_ids
  security_group_ids    = [aws_security_group.worker[0].id]
  ecr_repository_url    = data.terraform_remote_state.backend_ecr.outputs.repository_url
  container_image_tag   = var.worker_container_image_tag
  container_port        = 8080
  expose_container_port = false
  container_run_options = "--env-file /opt/salesnest/course-video-worker.env"
  container_command     = "python -m app.features.course_video.worker"
  key_name              = var.key_name
  associate_public_ip   = true
  aws_region            = var.aws_region
  target_group_arns     = []
  health_check_type     = "EC2"
  min_size              = 1
  max_size              = var.worker_max_size
  desired_capacity      = var.worker_desired_capacity
  root_volume_size_gb   = 80

  user_data_extra = <<-EOT
mkdir -p /opt/salesnest
touch /opt/salesnest/course-video-worker.env
chmod 600 /opt/salesnest/course-video-worker.env
# Env file is filled by deploy/SSM after terraform output env_snippet is applied.
EOT
}

resource "aws_iam_role_policy_attachment" "worker" {
  count      = var.enable_worker_ec2 ? 1 : 0
  role       = module.worker[0].iam_role_name
  policy_arn = module.course_video.worker_policy_arn
}

# Also attach worker policy to backend so a process on the API host can consume
# when enable_worker_ec2=false (dev / single-box mode).
resource "aws_iam_role_policy_attachment" "backend_worker" {
  count      = var.attach_worker_policy_to_backend ? 1 : 0
  role       = data.terraform_remote_state.backend_ec2.outputs.iam_role_name
  policy_arn = module.course_video.worker_policy_arn
}

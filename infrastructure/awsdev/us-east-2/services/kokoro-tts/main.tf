# ------------------------------------------------------------------------------
# awsdev Kokoro TTS (CPU) — OpenAI-compatible speech for course-video workers
# Matches LiveKit voice-agent size (t3.small). Internal NLB = stable URL for GHA.
# Image: ghcr.io/remsky/kokoro-fastapi-cpu (no GPU, no auth — VPC-only).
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

locals {
  name_prefix = "${var.project_name}-${var.environment}-kokoro-tts"
}

resource "aws_security_group" "kokoro" {
  name_prefix = "${local.name_prefix}-"
  description = "Kokoro-FastAPI TTS - port 8880 from API/worker only (no public)"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id

  ingress {
    from_port       = var.kokoro_port
    to_port         = var.kokoro_port
    protocol        = "tcp"
    security_groups = [data.terraform_remote_state.security.outputs.backend_sg_id]
    description     = "Backend API to Kokoro TTS"
  }

  # NLB health checks + course-video worker / other VPC clients
  ingress {
    from_port   = var.kokoro_port
    to_port     = var.kokoro_port
    protocol    = "tcp"
    cidr_blocks = [data.terraform_remote_state.network.outputs.vpc_cidr_block]
    description = "VPC-internal (NLB health + course-video worker)"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name        = "${local.name_prefix}"
    Project     = var.project_name
    Environment = var.environment
    Service     = "kokoro-tts"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_lb" "kokoro" {
  name               = "${var.project_name}-${var.environment}-kokoro"
  internal           = true
  load_balancer_type = "network"
  subnets            = data.terraform_remote_state.network.outputs.public_subnet_ids

  tags = {
    Name        = "${local.name_prefix}-nlb"
    Project     = var.project_name
    Environment = var.environment
    Service     = "kokoro-tts"
  }
}

resource "aws_lb_target_group" "kokoro" {
  name        = "${var.project_name}-${var.environment}-kokoro"
  port        = var.kokoro_port
  protocol    = "TCP"
  vpc_id      = data.terraform_remote_state.network.outputs.vpc_id
  target_type = "instance"

  health_check {
    enabled             = true
    protocol            = "TCP"
    port                = tostring(var.kokoro_port)
    healthy_threshold   = 2
    unhealthy_threshold = 2
    interval            = 30
  }

  tags = {
    Name = "${local.name_prefix}-tg"
  }
}

resource "aws_lb_listener" "kokoro" {
  load_balancer_arn = aws_lb.kokoro.arn
  port              = var.kokoro_port
  protocol          = "TCP"

  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.kokoro.arn
  }
}

module "kokoro" {
  source = "../../../../modules/aws/ec2"

  project_name          = var.project_name
  environment           = var.environment
  service_name          = "kokoro-tts"
  instance_display_name = "salesnest-kokoro-tts"
  container_name        = "kokoro-tts"
  instance_type         = var.instance_type
  subnet_ids            = data.terraform_remote_state.network.outputs.public_subnet_ids
  security_group_ids    = [aws_security_group.kokoro.id]
  # Public GHCR image — no ECR
  ecr_repository_url  = ""
  ecr_login           = false
  container_image_uri = var.kokoro_image
  container_port      = var.kokoro_port
  expose_container_port = true
  container_run_options = ""
  key_name              = var.key_name
  associate_public_ip   = true
  aws_region            = var.aws_region
  target_group_arns     = [aws_lb_target_group.kokoro.arn]
  health_check_type     = "ELB"
  min_size              = 1
  max_size              = 1
  desired_capacity      = 1
  root_volume_size_gb   = var.root_volume_size_gb

  user_data_extra = <<-EOT
# Kokoro image is ~5GB; add swap so t3.small (2GB RAM) can load the model.
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q '/swapfile' /etc/fstab || echo '/swapfile swap swap defaults 0 0' >> /etc/fstab
fi

# Survive salesnest-boot-guard (clears --restart on every reboot).
mkdir -p /opt/salesnest/bin
cat >/opt/salesnest/bin/start-kokoro.sh <<'SCRIPT'
#!/bin/bash
set -euo pipefail
IMAGE="${var.kokoro_image}"
NAME="kokoro-tts"
PORT="${var.kokoro_port}"
docker pull "$IMAGE" || true
if docker ps -a --format '{{.Names}}' | grep -qx "$NAME"; then
  docker update --restart=unless-stopped "$NAME" 2>/dev/null || true
  docker start "$NAME" 2>/dev/null || true
  if docker ps --format '{{.Names}}' | grep -qx "$NAME"; then
    exit 0
  fi
  docker rm -f "$NAME" 2>/dev/null || true
fi
docker run -d --name "$NAME" --restart unless-stopped -p "$PORT:$PORT" "$IMAGE"
SCRIPT
chmod +x /opt/salesnest/bin/start-kokoro.sh

cat >/etc/systemd/system/kokoro-tts.service <<'UNIT'
[Unit]
Description=Kokoro-FastAPI TTS container
After=docker.service salesnest-boot-guard.service
Wants=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/opt/salesnest/bin/start-kokoro.sh
ExecStop=/usr/bin/docker stop kokoro-tts
TimeoutStartSec=0

[Install]
WantedBy=multi-user.target
UNIT
systemctl daemon-reload
systemctl enable kokoro-tts.service
EOT
}

resource "aws_ssm_parameter" "kokoro_url" {
  name        = "/salesnest/${var.environment}/course-video/COURSE_VIDEO_KOKORO_URL"
  description = "Base URL for Kokoro-FastAPI (no /v1/audio/speech suffix — app appends it)"
  type        = "String"
  value       = "http://${aws_lb.kokoro.dns_name}:${var.kokoro_port}"
  overwrite   = true

  tags = {
    Project     = var.project_name
    Environment = var.environment
    Service     = "kokoro-tts"
  }
}

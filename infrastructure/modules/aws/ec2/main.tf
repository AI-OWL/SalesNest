# ------------------------------------------------------------------------------
# EC2 instance with IAM role for ECR pull + SSM; user_data runs container
# ------------------------------------------------------------------------------

data "aws_caller_identity" "current" {}
data "aws_region" "current" {}

locals {
  account_id      = data.aws_caller_identity.current.account_id
  region          = var.aws_region != "" ? var.aws_region : data.aws_region.current.name
  name            = "${var.project_name}-${var.environment}-${var.service_name}"
  instance_name   = var.instance_display_name != "" ? var.instance_display_name : local.name
  container_name  = var.container_name != "" ? var.container_name : var.service_name
  image_uri       = "${var.ecr_repository_url}:${var.container_image_tag}"
  port_publish    = var.expose_container_port ? "-p ${var.container_port}:${var.container_port}" : ""
  container_extra = trimspace(var.container_run_options)
}

# IAM role for EC2 (ECR pull + SSM for Run Command)
resource "aws_iam_role" "ec2" {
  name_prefix = "${local.name}-"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Action = "sts:AssumeRole"
        Effect = "Allow"
        Principal = {
          Service = "ec2.amazonaws.com"
        }
      }
    ]
  })

  tags = {
    Name = "${local.name}-role"
  }
}

resource "aws_iam_role_policy_attachment" "ecr" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly"
}

resource "aws_iam_role_policy_attachment" "ssm" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore"
}

resource "aws_iam_instance_profile" "ec2" {
  name_prefix = "${local.name}-"
  role        = aws_iam_role.ec2.name
}

# User data: install Docker, login ECR, pull and run container
locals {
  user_data = <<-EOT
#!/bin/bash
set -e
yum update -y
yum install -y docker
systemctl enable docker
systemctl start docker

# ECR login
aws ecr get-login-password --region ${local.region} | docker login --username AWS --password-stdin ${local.account_id}.dkr.ecr.${local.region}.amazonaws.com

${var.user_data_extra}

# Pull and run (idempotent: stop/rm if exists)
IMAGE="${local.image_uri}"
CONTAINER_NAME="${local.container_name}"
PORT=${var.container_port}

docker pull "$IMAGE" || true
docker stop $CONTAINER_NAME 2>/dev/null || true
docker rm $CONTAINER_NAME 2>/dev/null || true
docker run -d --name $CONTAINER_NAME --restart unless-stopped ${local.port_publish} ${local.container_extra} "$IMAGE"
EOT
}

data "aws_ami" "amazon_linux_2" {
  most_recent = true
  owners      = ["amazon"]

  filter {
    name   = "name"
    values = ["amzn2-ami-hvm-*-x86_64-gp2"]
  }

  filter {
    name   = "state"
    values = ["available"]
  }
}

resource "aws_instance" "main" {
  ami                         = data.aws_ami.amazon_linux_2.id
  instance_type               = var.instance_type
  subnet_id                   = var.subnet_id
  vpc_security_group_ids      = var.security_group_ids
  iam_instance_profile        = aws_iam_instance_profile.ec2.name
  key_name                    = var.key_name
  associate_public_ip_address = var.associate_public_ip
  user_data                   = local.user_data

  metadata_options {
    http_endpoint          = "enabled"
    http_tokens            = "required"
    instance_metadata_tags = "enabled"
  }

  root_block_device {
    volume_size           = var.root_volume_size_gb
    volume_type           = "gp3"
    encrypted             = true
    delete_on_termination = true
  }

  tags = {
    Name = local.instance_name
  }
}

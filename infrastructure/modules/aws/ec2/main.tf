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
  image_uri = trimspace(var.container_image_uri) != "" ? trimspace(var.container_image_uri) : (
    trimspace(var.ecr_repository_url) != "" ? "${var.ecr_repository_url}:${var.container_image_tag}" : ""
  )
  port_publish    = var.expose_container_port ? "-p ${var.container_port}:${var.container_port}" : ""
  container_extra = trimspace(var.container_run_options)
  container_cmd   = trimspace(var.container_command)
  do_ecr_login    = var.ecr_login && trimspace(var.ecr_repository_url) != ""
}

check "container_image_configured" {
  assert {
    condition     = local.image_uri != ""
    error_message = "Set container_image_uri or ecr_repository_url so the EC2 module knows which image to run."
  }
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

resource "aws_iam_role_policy_attachment" "cloudwatch_agent" {
  role       = aws_iam_role.ec2.name
  policy_arn = "arn:aws:iam::aws:policy/CloudWatchAgentServerPolicy"
}

resource "aws_iam_instance_profile" "ec2" {
  name_prefix = "${local.name}-"
  role        = aws_iam_role.ec2.name
}

locals {
  user_data = <<-EOT
#!/bin/bash
set -e
exec > >(tee /var/log/salesnest-user-data.log | logger -t salesnest-user-data -s 2>/dev/console) 2>&1

echo "[user-data] start $(date -u +%Y-%m-%dT%H:%M:%SZ)"

# Time sync — clock skew breaks SSM credential signatures.
yum install -y chrony amazon-ssm-agent docker amazon-cloudwatch-agent
systemctl enable chronyd amazon-ssm-agent docker
systemctl start chronyd
chronyc waitsync 30 0.1 0 0 2 || true

systemctl enable docker
systemctl start docker

# SSM agent must read IAM creds via IMDSv2 (required on this instance).
for attempt in 1 2 3 4 5 6 7 8 9 10; do
  TOKEN=$(curl -sf -X PUT "http://169.254.169.254/latest/api/token" \
    -H "X-aws-ec2-metadata-token-ttl-seconds: 21600" || true)
  if [ -n "$TOKEN" ]; then
  ROLE=$(curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
    http://169.254.169.254/latest/meta-data/iam/security-credentials/ | head -1 || true)
    if [ -n "$ROLE" ]; then
      echo "[user-data] IMDS IAM role: $ROLE"
      break
    fi
  fi
  echo "[user-data] waiting for instance profile (attempt $attempt)…"
  sleep 3
done

systemctl restart amazon-ssm-agent
sleep 2
systemctl is-active amazon-ssm-agent || true

# Run on every boot: stop auto-restarted containers before they OOM the host (t3.micro).
cat >/etc/systemd/system/salesnest-boot-guard.service <<'UNIT'
[Unit]
Description=SalesNest stop Docker workloads on boot until SSM deploy
After=docker.service
Wants=docker.service

[Service]
Type=oneshot
RemainAfterExit=yes
ExecStart=/bin/bash -c 'sleep 2; for id in $(docker ps -aq 2>/dev/null); do docker update --restart=no "$id" 2>/dev/null || true; docker stop -t 8 "$id" 2>/dev/null || true; done; docker system prune -f 2>/dev/null || true; { echo "=== $(date -u +%Y-%m-%dT%H:%M:%SZ) ==="; free -m; df -h /; } >> /var/log/salesnest-boot-guard.log 2>&1'

[Install]
WantedBy=multi-user.target
UNIT
systemctl enable salesnest-boot-guard.service

# Watchdog: recover from SSM agent credential hibernation after auto-updates.
mkdir -p /opt/salesnest/bin
cat >/opt/salesnest/bin/ssm-watchdog.sh <<'WATCHDOG'
#!/bin/bash
set -euo pipefail
TOKEN=$(curl -sf -X PUT "http://169.254.169.254/latest/api/token" \
  -H "X-aws-ec2-metadata-token-ttl-seconds: 21600" 2>/dev/null || true)
if [ -z "$TOKEN" ]; then
  exit 0
fi
ROLE=$(curl -sf -H "X-aws-ec2-metadata-token: $TOKEN" \
  http://169.254.169.254/latest/meta-data/iam/security-credentials/ 2>/dev/null | head -1 || true)
if [ -z "$ROLE" ]; then
  systemctl restart amazon-ssm-agent || true
  exit 0
fi
if ! systemctl is-active --quiet amazon-ssm-agent; then
  systemctl restart amazon-ssm-agent || true
fi
WATCHDOG
chmod +x /opt/salesnest/bin/ssm-watchdog.sh
echo "*/10 * * * * root /opt/salesnest/bin/ssm-watchdog.sh" >/etc/cron.d/salesnest-ssm-watchdog
chmod 644 /etc/cron.d/salesnest-ssm-watchdog

# CloudWatch agent — memory metrics for ASG target tracking
mkdir -p /opt/aws/amazon-cloudwatch-agent/etc
cat >/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json <<'CWCONFIG'
{
  "metrics": {
    "append_dimensions": {
      "InstanceId": "$${aws:InstanceId}",
      "AutoScalingGroupName": "$${aws:AutoScalingGroupName}"
    },
    "metrics_collected": {
      "mem": {
        "measurement": ["mem_used_percent"],
        "metrics_collection_interval": 60
      }
    }
  }
}
CWCONFIG
/opt/aws/amazon-cloudwatch-agent/bin/amazon-cloudwatch-agent-ctl -a fetch-config -m ec2 -c file:/opt/aws/amazon-cloudwatch-agent/etc/amazon-cloudwatch-agent.json -s

%{ if local.do_ecr_login ~}
# ECR login
aws ecr get-login-password --region ${local.region} | docker login --username AWS --password-stdin ${local.account_id}.dkr.ecr.${local.region}.amazonaws.com
%{ endif ~}

${var.user_data_extra}

# Pull and run (idempotent: stop/rm if exists). Do not fail cloud-init if image is huge.
IMAGE="${local.image_uri}"
CONTAINER_NAME="${local.container_name}"
PORT=${var.container_port}

docker system prune -f 2>/dev/null || true
docker pull "$IMAGE" || true
docker stop $CONTAINER_NAME 2>/dev/null || true
docker rm $CONTAINER_NAME 2>/dev/null || true
docker run -d --name $CONTAINER_NAME --restart unless-stopped ${local.port_publish} ${local.container_extra} "$IMAGE" ${local.container_cmd} || echo "[user-data] container start deferred — use SSM deploy"

echo "[user-data] done $(date -u +%Y-%m-%dT%H:%M:%SZ)"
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

resource "aws_launch_template" "main" {
  name_prefix   = "${local.name}-"
  image_id      = data.aws_ami.amazon_linux_2.id
  instance_type = var.instance_type
  key_name      = var.key_name

  iam_instance_profile {
    name = aws_iam_instance_profile.ec2.name
  }

  network_interfaces {
    associate_public_ip_address = var.associate_public_ip
    security_groups             = var.security_group_ids
    delete_on_termination       = true
  }

  metadata_options {
    http_endpoint               = "enabled"
    http_tokens                  = "required"
    # Docker bridge adds a hop; hop_limit=1 blocks IMDSv2 from containers (NoCredentialsError → S3 404s).
    http_put_response_hop_limit = 2
    instance_metadata_tags      = "enabled"
  }

  block_device_mappings {
    device_name = data.aws_ami.amazon_linux_2.root_device_name

    ebs {
      volume_size           = var.root_volume_size_gb
      volume_type           = "gp3"
      encrypted              = true
      delete_on_termination = true
    }
  }

  user_data = base64encode(local.user_data)

  tag_specifications {
    resource_type = "instance"
    tags = {
      Name = local.instance_name
    }
  }

  tag_specifications {
    resource_type = "volume"
    tags = {
      Name = local.instance_name
    }
  }

  tags = {
    Name = "${local.name}-lt"
  }

  lifecycle {
    create_before_destroy = true
  }
}

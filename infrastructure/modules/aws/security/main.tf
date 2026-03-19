# ------------------------------------------------------------------------------
# Reusable security groups: ALB, backend EC2, frontend EC2
# ------------------------------------------------------------------------------

resource "aws_security_group" "alb" {
  count       = var.use_alb ? 1 : 0
  name_prefix = "${var.project_name}-${var.environment}-alb-"
  description = "ALB security group"
  vpc_id      = var.vpc_id

  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
  }

  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-alb-sg"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "backend" {
  name_prefix = "${var.project_name}-${var.environment}-backend-"
  description = "Backend EC2/container - allow ALB and SSM"
  vpc_id      = var.vpc_id

  dynamic "ingress" {
    for_each = var.use_alb ? [1] : []
    content {
      from_port       = var.backend_port
      to_port         = var.backend_port
      protocol        = "tcp"
      security_groups = [aws_security_group.alb[0].id]
      description     = "From ALB"
    }
  }
  # Allow direct access to backend port (EC2 IP:8000) when no ALB or for dev access
  ingress {
    from_port   = var.backend_port
    to_port     = var.backend_port
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
    description = "Direct (EC2 IP or no ALB)"
  }

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
    description = "SSH (restrict in prod)"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-backend-sg"
  }

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_security_group" "frontend" {
  name_prefix = "${var.project_name}-${var.environment}-frontend-"
  description = "Frontend EC2/container - allow ALB and SSM"
  vpc_id      = var.vpc_id

  dynamic "ingress" {
    for_each = var.use_alb ? [1] : []
    content {
      from_port       = var.frontend_port
      to_port         = var.frontend_port
      protocol        = "tcp"
      security_groups = [aws_security_group.alb[0].id]
      description     = "From ALB"
    }
  }
  # Allow direct access to frontend port (EC2 IP:3000) when no ALB or for dev access
  ingress {
    from_port   = var.frontend_port
    to_port     = var.frontend_port
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
    description = "Direct (EC2 IP or no ALB)"
  }

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = var.allowed_ingress_cidrs
    description = "SSH (restrict in prod)"
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "${var.project_name}-${var.environment}-frontend-sg"
  }

  lifecycle {
    create_before_destroy = true
  }
}

# ------------------------------------------------------------------------------
# Public hosted zone only (apply before ALB so ACM DNS validation can use it)
# ------------------------------------------------------------------------------

resource "aws_route53_zone" "main" {
  name = var.domain

  tags = {
    Name        = "${var.project_name}-${var.environment}-zone"
    Project     = var.project_name
    Environment = var.environment
  }
}

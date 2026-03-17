# ------------------------------------------------------------------------------
# Route53: public hosted zone for domain + A record (alias) pointing to ALB
# You must delegate the domain to this zone (set NS records at your registrar).
# ------------------------------------------------------------------------------

resource "aws_route53_zone" "main" {
  name = var.domain

  tags = {
    Name        = "${var.project_name}-${var.environment}-zone"
    Project     = var.project_name
    Environment = var.environment
  }
}

resource "aws_route53_record" "app" {
  zone_id = aws_route53_zone.main.zone_id
  name    = var.record_name != "" ? "${var.record_name}.${var.domain}" : var.domain
  type    = "A"

  alias {
    name                   = var.alb_dns_name
    zone_id                = var.alb_zone_id
    evaluate_target_health = true
  }
}

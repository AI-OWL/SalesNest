# ------------------------------------------------------------------------------
# Alias A record (apex or subdomain) → Application Load Balancer
# Requires an existing hosted zone (from dns-hosted-zone stack)
# ------------------------------------------------------------------------------

resource "aws_route53_record" "app" {
  zone_id = var.zone_id
  name    = var.record_name != "" ? "${var.record_name}.${var.domain}" : var.domain
  type    = "A"

  alias {
    name                   = var.alb_dns_name
    zone_id                = var.alb_zone_id
    evaluate_target_health = true
  }
}

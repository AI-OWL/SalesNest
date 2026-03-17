output "zone_id" {
  description = "Route53 hosted zone ID"
  value       = aws_route53_zone.main.zone_id
}

output "name_servers" {
  description = "NS records to set at your domain registrar to delegate to this zone"
  value       = aws_route53_zone.main.name_servers
}

output "app_fqdn" {
  description = "Fully qualified domain name of the app A record (e.g. app.salesnest.com)"
  value       = aws_route53_record.app.fqdn
}

output "zone_id" {
  description = "Route53 hosted zone ID"
  value       = aws_route53_zone.main.zone_id
}

output "name_servers" {
  description = "Delegate your domain at the registrar to these NS records"
  value       = aws_route53_zone.main.name_servers
}

output "zone_name" {
  value = aws_route53_zone.main.name
}

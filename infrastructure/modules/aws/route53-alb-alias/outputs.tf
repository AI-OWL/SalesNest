output "app_fqdn" {
  description = "FQDN of the app A record"
  value       = aws_route53_record.app.fqdn
}

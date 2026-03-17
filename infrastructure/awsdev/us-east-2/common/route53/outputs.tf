output "zone_id" {
  value = module.route53.zone_id
}

output "name_servers" {
  description = "Set these NS records at your domain registrar to delegate to this zone"
  value       = module.route53.name_servers
}

output "app_fqdn" {
  description = "App URL (e.g. http://app.yourdomain.com)"
  value       = module.route53.app_fqdn
}

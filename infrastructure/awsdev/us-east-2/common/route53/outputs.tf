output "zone_id" {
  description = "From dns-zone remote state"
  value       = data.terraform_remote_state.dns_zone.outputs.zone_id
}

output "name_servers" {
  description = "Delegate the domain at your registrar to these (from dns-zone)"
  value       = data.terraform_remote_state.dns_zone.outputs.name_servers
}

output "app_fqdn" {
  description = "FQDN of the alias to the ALB"
  value       = module.app_alias.app_fqdn
}

output "www_fqdn" {
  description = "FQDN of www alias when create_www_alias is true"
  value       = try(module.www_alias[0].app_fqdn, null)
}

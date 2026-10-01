output "zone_name" {
  description = "Cloud DNS managed zone name (resource name, not FQDN)"
  value       = google_dns_managed_zone.salesnest_org.name
}

output "name_servers" {
  description = "Delegation name servers for salesnest.org (configure at registrar)"
  value       = google_dns_managed_zone.salesnest_org.name_servers
}

output "lb_ip_address" {
  description = "Global load balancer IPv4 address"
  value       = module.lb.lb_ip_address
}

output "dns_authorization_records" {
  description = "Certificate Manager DNS authorization CNAME records"
  value       = module.lb.dns_authorization_records
}

output "url_map_name" {
  description = "Primary HTTPS URL map name"
  value       = module.lb.url_map_name
}

output "backend_service_names" {
  description = "Backend service names"
  value       = module.lb.backend_service_names
}

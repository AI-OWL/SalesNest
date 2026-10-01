output "lb_ip_address" {
  description = "Reserved global IPv4 address for the external load balancer"
  value       = google_compute_global_address.lb.address
}

output "dns_authorization_records" {
  description = "DNS CNAME records to create for Certificate Manager domain validation"
  value = [
    for d in var.domains : {
      domain = d
      name   = google_certificate_manager_dns_authorization.domain[d].dns_resource_record[0].name
      type   = google_certificate_manager_dns_authorization.domain[d].dns_resource_record[0].type
      data   = google_certificate_manager_dns_authorization.domain[d].dns_resource_record[0].data
    }
  ]
}

output "url_map_name" {
  description = "Name of the primary HTTPS URL map"
  value       = google_compute_url_map.main.name
}

output "backend_service_names" {
  description = "Backend service resource names"
  value = {
    frontend    = google_compute_backend_service.frontend.name
    backend     = google_compute_backend_service.backend.name
    voice_agent = google_compute_backend_service.voice_agent.name
  }
}

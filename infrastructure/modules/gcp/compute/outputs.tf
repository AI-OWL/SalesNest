output "instance_group" {
  description = "Self link of the regional instance group manager"
  value       = google_compute_region_instance_group_manager.main.self_link
}

output "instance_template" {
  description = "Self link of the instance template used by the MIG"
  value       = google_compute_instance_template.main.self_link
}

output "service_account_email" {
  description = "Email of the GCE service account attached to instances"
  value       = google_service_account.compute.email
}

output "health_check" {
  description = "ID of the HTTP health check used for auto-healing"
  value       = google_compute_region_health_check.main.id
}

output "instance_group" {
  description = "Self link of the backend regional instance group (instanceGroups URL for LB backends)"
  value       = module.backend.instance_group
}

output "instance_template" {
  description = "Self link of the backend instance template"
  value       = module.backend.instance_template
}

output "service_account_email" {
  description = "Service account email used by backend VMs"
  value       = module.backend.service_account_email
}

output "deal_feed_bucket" {
  description = "Private Cloud Storage bucket for Drop photos and videos"
  value       = google_storage_bucket.deal_feed.name
}

output "training_recordings_bucket" {
  description = "Private Cloud Storage bucket for Training Hub practice-call recordings"
  value       = google_storage_bucket.training_recordings.name
}

output "health_check" {
  description = "Health check ID for backend auto-healing"
  value       = module.backend.health_check
}

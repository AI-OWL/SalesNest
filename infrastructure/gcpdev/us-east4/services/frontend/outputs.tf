output "instance_group" {
  description = "Self link of the frontend regional instance group (instanceGroups URL for LB backends)"
  value       = module.frontend.instance_group
}

output "instance_template" {
  description = "Self link of the frontend instance template"
  value       = module.frontend.instance_template
}

output "service_account_email" {
  description = "Service account email used by frontend VMs"
  value       = module.frontend.service_account_email
}

output "health_check" {
  description = "Health check ID for frontend auto-healing"
  value       = module.frontend.health_check
}

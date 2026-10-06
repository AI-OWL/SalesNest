output "instance_group" {
  description = "Self link of the voice-agent regional instance group (instanceGroups URL for LB backends)"
  value       = module.voice_agent.instance_group
}

output "instance_template" {
  description = "Self link of the voice-agent instance template"
  value       = module.voice_agent.instance_template
}

output "service_account_email" {
  description = "Service account email used by voice-agent VMs"
  value       = module.voice_agent.service_account_email
}

output "health_check" {
  description = "Health check ID for voice-agent auto-healing"
  value       = module.voice_agent.health_check
}

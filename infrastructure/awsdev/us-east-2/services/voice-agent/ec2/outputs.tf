output "instance_id" {
  description = "Primary voice-agent instance (index 0) — backwards compatible"
  value       = module.voice_agent[0].instance_id
}

output "instance_ids" {
  description = "All voice-agent instance IDs"
  value       = [for m in module.voice_agent : m.instance_id]
}

output "instance_ids_csv" {
  description = "Comma-separated instance IDs for GitHub secret VOICE_AGENT_INSTANCE_IDS"
  value       = join(",", [for m in module.voice_agent : m.instance_id])
}

output "public_ip" {
  value = module.voice_agent[0].public_ip
}

output "public_ips" {
  value = [for m in module.voice_agent : m.public_ip]
}

output "private_ip" {
  value = module.voice_agent[0].private_ip
}

output "private_ips" {
  value = [for m in module.voice_agent : m.private_ip]
}

output "instance_name" {
  value = "salesnest-voice-agent"
}

output "instance_names" {
  value = [for i, _ in module.voice_agent : "salesnest-voice-agent-${i + 1}"]
}

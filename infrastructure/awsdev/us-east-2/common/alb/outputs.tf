output "alb_dns_name" {
  description = "ALB DNS name — use http://<this> to reach the app (API at /api/*)"
  value       = module.alb.alb_dns_name
}

output "alb_zone_id" {
  value = module.alb.alb_zone_id
}

output "backend_target_group_arn" {
  value = module.alb.backend_target_group_arn
}

output "frontend_target_group_arn" {
  value = module.alb.frontend_target_group_arn
}

output "voice_agent_target_group_arn" {
  value = module.alb.voice_agent_target_group_arn
}

output "acm_certificate_arn" {
  value = module.alb.acm_certificate_arn
}

output "https_enabled" {
  value = module.alb.https_enabled
}

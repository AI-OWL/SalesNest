output "alb_arn" {
  description = "ARN of the Application Load Balancer"
  value       = aws_lb.main.arn
}

output "alb_dns_name" {
  description = "DNS name of the ALB (use for CNAME or browser access)"
  value       = aws_lb.main.dns_name
}

output "alb_zone_id" {
  description = "Route53 zone ID of the ALB (for alias records)"
  value       = aws_lb.main.zone_id
}

output "backend_target_group_arn" {
  description = "ARN of the backend target group"
  value       = aws_lb_target_group.backend.arn
}

output "frontend_target_group_arn" {
  description = "ARN of the frontend target group"
  value       = aws_lb_target_group.frontend.arn
}

output "voice_agent_target_group_arn" {
  description = "ARN of the voice agent target group"
  value       = aws_lb_target_group.voice_agent.arn
}

output "acm_certificate_arn" {
  description = "ACM certificate ARN in use for HTTPS (empty if HTTP-only)"
  value       = local.https_enabled ? local.certificate_arn_effective : ""
}

output "https_enabled" {
  description = "Whether the ALB exposes HTTPS on 443"
  value       = local.https_enabled
}

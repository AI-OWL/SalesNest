output "alb_sg_id" {
  description = "Security group ID for ALB (null if use_alb = false)"
  value       = var.use_alb ? aws_security_group.alb[0].id : null
}

output "backend_sg_id" {
  description = "Security group ID for backend EC2"
  value       = aws_security_group.backend.id
}

output "frontend_sg_id" {
  description = "Security group ID for frontend EC2"
  value       = aws_security_group.frontend.id
}

output "voice_agent_sg_id" {
  description = "Security group ID for LiveKit voice worker EC2"
  value       = aws_security_group.voice_agent.id
}

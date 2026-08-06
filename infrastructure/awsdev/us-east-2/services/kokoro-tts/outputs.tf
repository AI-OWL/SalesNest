output "kokoro_base_url" {
  description = "Set COURSE_VIDEO_KOKORO_URL to this (app appends /v1/audio/speech)"
  value       = "http://${aws_lb.kokoro.dns_name}:${var.kokoro_port}"
}

output "kokoro_nlb_dns_name" {
  value = aws_lb.kokoro.dns_name
}

output "kokoro_security_group_id" {
  value = aws_security_group.kokoro.id
}

output "kokoro_asg_name" {
  value = module.kokoro.asg_name
}

output "kokoro_ssm_parameter_name" {
  value = aws_ssm_parameter.kokoro_url.name
}

output "env_snippet" {
  description = "Paste into backend.env / course-video-worker.env and GitHub var COURSE_VIDEO_KOKORO_URL"
  value       = <<-EOT
COURSE_VIDEO_KOKORO_URL=http://${aws_lb.kokoro.dns_name}:${var.kokoro_port}
COURSE_VIDEO_KOKORO_VOICE=af_heart
COURSE_VIDEO_KOKORO_TIMEOUT_SECONDS=120
  EOT
}

output "s3_bucket_name" {
  value = module.course_video.s3_bucket_name
}

output "cloudfront_domain_name" {
  value = module.course_video.cloudfront_domain_name
}

output "cloudfront_distribution_id" {
  value = module.course_video.cloudfront_distribution_id
}

output "cloudfront_key_pair_id" {
  value = module.course_video.cloudfront_key_pair_id
}

output "cloudfront_signing_secret_arn" {
  value = module.course_video.cloudfront_signing_secret_arn
}

output "sqs_queue_url" {
  value = module.course_video.sqs_queue_url
}

output "sqs_dlq_url" {
  value = module.course_video.sqs_dlq_url
}

output "worker_asg_name" {
  value = try(module.worker[0].asg_name, null)
}

output "worker_security_group_id" {
  value = try(aws_security_group.worker[0].id, null)
}

output "env_snippet" {
  description = "Values to put in backend.env and course-video-worker.env"
  value       = "${module.course_video.env_snippet}${local.kokoro_env_lines}"
}

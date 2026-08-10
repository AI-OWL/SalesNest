output "s3_bucket_name" {
  value = aws_s3_bucket.media.id
}

output "s3_bucket_arn" {
  value = aws_s3_bucket.media.arn
}

output "cloudfront_distribution_id" {
  value = aws_cloudfront_distribution.media.id
}

output "cloudfront_domain_name" {
  value = aws_cloudfront_distribution.media.domain_name
}

output "cloudfront_key_pair_id" {
  value = aws_cloudfront_public_key.media.id
}

output "cloudfront_signing_secret_arn" {
  value = aws_secretsmanager_secret.cf_private_key.arn
}

output "sqs_queue_url" {
  value = aws_sqs_queue.jobs.url
}

output "sqs_queue_arn" {
  value = aws_sqs_queue.jobs.arn
}

output "sqs_dlq_url" {
  value = aws_sqs_queue.dlq.url
}

output "api_policy_arn" {
  value = aws_iam_policy.api.arn
}

output "worker_policy_arn" {
  value = aws_iam_policy.worker.arn
}

output "env_snippet" {
  description = "Paste into backend.env / worker env after apply"
  value       = <<-EOT
AWS_REGION=${local.region}
COURSE_VIDEO_S3_BUCKET=${aws_s3_bucket.media.id}
COURSE_VIDEO_CLOUDFRONT_DOMAIN=${aws_cloudfront_distribution.media.domain_name}
COURSE_VIDEO_CLOUDFRONT_KEY_PAIR_ID=${aws_cloudfront_public_key.media.id}
COURSE_VIDEO_CLOUDFRONT_SIGNING_SECRET_ARN=${aws_secretsmanager_secret.cf_private_key.arn}
COURSE_VIDEO_SQS_QUEUE_URL=${aws_sqs_queue.jobs.url}
COURSE_VIDEO_VISIBILITY_TIMEOUT_SECONDS=${var.sqs_visibility_timeout_seconds}
COURSE_VIDEO_AUTO_ENQUEUE=true
COURSE_VIDEO_CAPTION_BACKEND=whisperx
COURSE_VIDEO_WHISPERX_MODEL=base
COURSE_VIDEO_WHISPERX_DEVICE=cpu
COURSE_VIDEO_WHISPERX_COMPUTE_TYPE=int8
COURSE_VIDEO_ENABLED=true
COURSE_VIDEO_RENDER_MODE=auto
  EOT
}

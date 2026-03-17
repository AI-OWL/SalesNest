output "role_arn" {
  description = "ARN of the IAM role for GitHub Actions — set as secret AWS_ROLE_ARN_TO_ASSUME"
  value       = aws_iam_role.github_deploy.arn
}

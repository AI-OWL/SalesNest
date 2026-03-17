output "repository_url" {
  description = "ECR repository URL (without tag)"
  value       = aws_ecr_repository.repo.repository_url
}

output "repository_name" {
  description = "ECR repository name"
  value       = aws_ecr_repository.repo.name
}

output "repository_arn" {
  description = "ECR repository ARN"
  value       = aws_ecr_repository.repo.arn
}

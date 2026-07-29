output "asg_name" {
  description = "Name of the Auto Scaling Group"
  value       = aws_autoscaling_group.main.name
}

output "asg_arn" {
  description = "ARN of the Auto Scaling Group"
  value       = aws_autoscaling_group.main.arn
}

output "iam_role_name" {
  description = "IAM role name (for SSM Run Command targeting)"
  value       = aws_iam_role.ec2.name
}

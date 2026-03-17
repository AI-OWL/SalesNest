output "instance_id" {
  description = "EC2 instance ID"
  value       = aws_instance.main.id
}

output "private_ip" {
  description = "Private IP of the instance"
  value       = aws_instance.main.private_ip
}

output "public_ip" {
  description = "Public IP (if associate_public_ip = true)"
  value       = aws_instance.main.public_ip
}

output "iam_role_name" {
  description = "IAM role name (for SSM Run Command targeting)"
  value       = aws_iam_role.ec2.name
}

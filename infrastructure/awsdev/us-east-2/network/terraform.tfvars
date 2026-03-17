# Values for us-east-2 (AZs from: aws ec2 describe-availability-zones --region us-east-2)
aws_region   = "us-east-2"
project_name = "salesnest"
environment  = "dev"

vpc_cidr = "10.0.0.0/16"

# All 3 AZs in us-east-2 (us-east-2a, us-east-2b, us-east-2c)
availability_zones = ["us-east-2a", "us-east-2b", "us-east-2c"]

# One CIDR per AZ (3 subnets each for public and private)
public_subnet_cidrs  = ["10.0.0.0/20", "10.0.16.0/20", "10.0.32.0/20"]
private_subnet_cidrs = ["10.0.128.0/20", "10.0.144.0/20", "10.0.160.0/20"]

enable_nat_gateway = true
single_nat_gateway = true

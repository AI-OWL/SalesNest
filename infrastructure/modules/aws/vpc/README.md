# Module: VPC

**What this module does:** Creates a reusable VPC and network layout for AWS.

- **VPC** with a configurable CIDR.
- **Public subnets** (one per AZ) with a route to an Internet Gateway for outbound and direct public access.
- **Private subnets** (one per AZ) with a route to an optional NAT Gateway(s) for outbound-only access.
- **Internet Gateway** and optionally **NAT Gateway(s)** (single or one per AZ), with Elastic IPs and route table associations.

Used by the `network` stack in `awsdev/us-east-2/network`. Outputs (`vpc_id`, `public_subnet_ids`, `private_subnet_ids`) are consumed by security-groups, ALB, and EC2 stacks.

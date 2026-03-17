# Stack: Network (us-east-2)

**What this Terraform does:** Creates the VPC and network layout for the dev environment in `us-east-2`.

It calls the shared **vpc** module with variables (CIDR, availability zones, subnet CIDRs, NAT options) and stores its state in the bootstrap S3 bucket. Outputs (`vpc_id`, `public_subnet_ids`, `private_subnet_ids`, etc.) are read by security-groups, ALB, and EC2 stacks via `terraform_remote_state`.

**Depends on:** Bootstrap (for S3 backend; use `backend.hcl` with bucket and DynamoDB table).

**Apply order:** After bootstrap; before security-groups, ALB, and EC2.

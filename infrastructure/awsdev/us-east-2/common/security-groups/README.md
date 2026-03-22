# Stack: Security groups (common)

**What this Terraform does:** Creates security groups for the ALB, backend EC2, and frontend EC2 in the dev VPC.

It reads the VPC ID from the **network** remote state and calls the **security** module. When `use_alb = true` (default), it creates the ALB security group and configures backend/frontend groups so only the ALB can reach the app ports. When `use_alb = false`, backend and frontend allow direct access on app ports from `allowed_ingress_cidrs`.

**Depends on:** Network.

**Apply order:** After network; before ALB and EC2.

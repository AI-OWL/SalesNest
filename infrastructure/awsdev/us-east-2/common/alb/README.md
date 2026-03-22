# Stack: Application Load Balancer (common)

**What this Terraform does:** Creates the ALB, target groups, listener, and path-based routing for the dev environment.

It reads from **network** (VPC, public subnets), **security-groups** (ALB SG), and **backend/ec2** and **frontend/ec2** (instance IDs). It calls the **alb** module to create the ALB in public subnets, backend and frontend target groups (with health checks), an HTTP listener on port 80 (default → frontend), a rule for `/api/*` → backend, and target group attachments for the two instances.

**Depends on:** Network, security-groups, backend EC2, frontend EC2. Requires `use_alb = true` in security-groups.

**Apply order:** After both EC2 stacks. Then use `terraform output alb_dns_name` as the app URL.

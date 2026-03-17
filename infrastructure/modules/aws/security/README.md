# Module: Security groups

**What this module does:** Creates security groups for the ALB and for the backend and frontend EC2 instances.

- **ALB security group** (only when `use_alb = true`): Allows inbound 80 and 443 from configurable CIDRs; outbound all. Used by the ALB so it can receive traffic from the internet.
- **Backend EC2 security group:** When `use_alb = true`, allows app port (default 8000) only from the ALB security group; when `use_alb = false`, allows that port from `allowed_ingress_cidrs`. Also allows SSH (22) from `allowed_ingress_cidrs`. Outbound all.
- **Frontend EC2 security group:** Same pattern for the frontend app port (default 3000).

Used by the `common/security-groups` stack. Outputs (`alb_sg_id`, `backend_sg_id`, `frontend_sg_id`) are used by the ALB module and EC2 stacks.

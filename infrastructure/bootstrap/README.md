# Bootstrap

**What this Terraform does:** One-time setup of the remote backend used by all other stacks.

- **S3 bucket:** Stores Terraform state files (versioned, encrypted, block public access). Every other stack (network, security-groups, alb, etc.) stores its state in this bucket under a different key.
- **DynamoDB table:** Used only for **state locking** so that two `terraform apply` runs cannot corrupt the same state file. The application does not use DynamoDB; the app database is Supabase.

This stack has **no backend block**; its state stays local. After apply, copy the bucket name and DynamoDB table name into a `backend.hcl` file (see `backend.hcl.example` in other stacks) and use `terraform init -backend-config=backend.hcl` when initializing the other stacks.

**Apply order:** First, before any other stack.

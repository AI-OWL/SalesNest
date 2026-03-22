# Stack: GitHub OIDC (account)

**What this Terraform does:** Sets up IAM so GitHub Actions can deploy without long-lived AWS keys.

- **OIDC provider:** Registers `token.actions.githubusercontent.com` with AWS so GitHub can issue OIDC tokens.
- **IAM role:** Trusts the OIDC provider for your repo and allowed branches (e.g. `main`). The role has a policy that allows: `ecr:GetAuthorizationToken`, ECR push to the backend and frontend repos, and `ssm:SendCommand` on EC2 instances (so the deploy workflow can run the deploy script on backend and frontend instances).

After apply, set the GitHub secret `AWS_ROLE_ARN_TO_ASSUME` to the role ARN from `terraform output role_arn`. The deploy workflow uses this for `role-to-assume` and does not need access keys.

**Depends on:** None (can be applied early). ECR repo names must match the repos created by the backend/frontend ECR stacks (use the same names in variables).

**Apply order:** Can be step 2 after bootstrap; or after ECR so repo names are known.

# salesnest.org on AWS — Terraform apply order (ALB + HTTPS)

This matches the layout under `infrastructure/awsdev/us-east-2/`: **ECR → EC2** for frontend and backend, traffic from the internet hits an **ALB** on **80/443**, **`/` → frontend:3000**, **`/api/*` → backend:8000**, TLS terminated on the ALB.

**Full step-by-step (commands, checks, GitHub, Supabase):** [AWS_E2E_DEPLOYMENT.md](./AWS_E2E_DEPLOYMENT.md).

## 1. One-time: S3 backend + vars

Use your real state bucket and region when running `terraform init` (see each stack’s `backend.tf` / `backend.hcl.example`).

## 2. Apply order

| Order | Stack | Why |
|------|--------|-----|
| 1 | `network` | VPC, subnets |
| 2 | `common/dns-zone` | Public hosted zone for `salesnest.org` |
| 3 | `common/security-groups` | ALB + EC2 security groups (`use_alb = true`) |
| 4 | `services/backend/ec2` | Backend instance |
| 5 | `services/frontend/ec2` | Frontend instance |
| 6 | `common/alb` | ALB, target groups, **ACM cert + validation** (reads `dns-zone` `zone_id`) |
| 7 | `common/route53` | Alias `A` **apex** (+ optional `www`) → ALB |

## 3. Registrar

After **`dns-zone`** apply, set your domain’s **NS** at the registrar to the output **`name_servers`** from that stack. ACM DNS validation for the certificate also uses this zone (managed by the **alb** module).

Until NS are correct, public DNS and the managed certificate may not validate.

## 4. GitHub Actions / app env

Align public URLs with the ALB (same host, no port in the browser):

- **`https://salesnest.org`** (and optionally `https://www.salesnest.org`)
- API: **`https://salesnest.org/api/...`** (not a separate API hostname unless you change ALB rules)

Set repository variables (or secrets) so builds match, for example:

- `FRONTEND_PUBLIC_URL` = `https://salesnest.org`
- **`API_PUBLIC_URL`** = `https://salesnest.org` as well (same host; the ALB sends `/api/*` to the backend). Do **not** point this at `:8000` on an instance IP for public users.
- Workflows derive **`NEXT_PUBLIC_WS_URL`** / WebSocket URL from `API_PUBLIC_URL` (e.g. `wss://salesnest.org`). Ensure your app exposes the voice/WebSocket endpoint on a path the ALB can reach (you may need an ALB listener rule or stickiness for WebSockets — validate in AWS if you use voice).
- Backend/OAuth redirect URIs must allow `https://salesnest.org/...`.

## 5. Migrating existing Terraform state

If **`common/route53`** previously created **`aws_route53_zone`**:

1. Stop managing the zone from the old state: e.g. `terraform state rm 'module.route53.aws_route53_zone.main'` (exact address depends on your old config).
2. Import the existing zone into **`common/dns-zone`** or create the zone once in **`dns-zone`** and remove duplicate resources — **do not** create two zones for the same domain.

The **`modules/aws/route53`** monolith (zone + alias) is deprecated in favor of **`dns-hosted-zone`** + **`route53-alb-alias`**.

## 6. Optional: bring your own ACM cert

In **`common/alb`** set `create_managed_certificate = false`, `acm_certificate_arn = "arn:aws:acm:..."` (cert must be in the **same region** as the ALB, e.g. `us-east-2`).

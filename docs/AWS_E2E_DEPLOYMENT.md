# End-to-end: AWS deployment (Terraform + ECR + EC2 + GitHub Actions)

This guide walks you from **zero** to **`https://salesnest.org`** behaving like **local** (`localhost:3000` + `localhost:8000`), using the repo layout under `infrastructure/awsdev/us-east-2/`.

**Traffic path:** Internet → **Route 53** → **ALB (443)** → **frontend EC2:3000** or **`/api/*` → backend EC2:8000**.

---

## Phase 0 — Prerequisites (one-time on your laptop)

| Check | Command / action |
|--------|-------------------|
| AWS CLI v2 | `aws --version` |
| Terraform ≥ 1.5 | `terraform version` |
| AWS credentials | `aws sts get-caller-identity` → must show your account |
| Git repo | Cloned; you can push to `main` (or run workflows from your default branch) |
| Domain | `salesnest.org` (or yours) ready to delegate NS to Route 53 |

**Set these for all Terraform commands below**

- **`TF_STATE_BUCKET`** — you choose a **globally unique** S3 bucket name before bootstrap (see `infrastructure/bootstrap/terraform.tfvars.example`).
- **`TF_LOCK_TABLE`** — DynamoDB lock table name **you choose for bootstrap** (default below). It is **not** “from bootstrap output” on first run; bootstrap **creates** it.

```bash
export AWS_REGION=us-east-2
export TF_STATE_BUCKET="your-unique-terraform-state-bucket-name"   # YOU pick (globally unique)
export TF_LOCK_TABLE="salesnest-terraform-locks"                  # default; must NOT be empty
export TF_DOMAIN="salesnest.org"
```

> **If `TF_LOCK_TABLE` is unset or empty**, `terraform apply` will pass `lock_table_name=` and AWS will error (and can destroy the old table during a replace). Always set it or use the default below.

---

## Phase 1 — Terraform state bucket (bootstrap, local state)

**Run once per AWS account/region** (state for this stack stays **local** — do not add an S3 backend here).

Use a **non-empty** lock table name (default if you skip `export TF_LOCK_TABLE`):

```bash
cd infrastructure/bootstrap
export TF_LOCK_TABLE="${TF_LOCK_TABLE:-salesnest-terraform-locks}"

terraform init
terraform plan \
  -var="aws_region=$AWS_REGION" \
  -var="state_bucket_name=$TF_STATE_BUCKET" \
  -var="lock_table_name=$TF_LOCK_TABLE"
terraform apply \
  -var="aws_region=$AWS_REGION" \
  -var="state_bucket_name=$TF_STATE_BUCKET" \
  -var="lock_table_name=$TF_LOCK_TABLE"
```

Or copy `terraform.tfvars.example` → `terraform.tfvars` and set **`lock_table_name`** explicitly (never leave it blank).

**Checks after apply**

- `terraform output` shows S3 bucket name and DynamoDB table name.
- `aws s3 ls "s3://$TF_STATE_BUCKET"` works.
- `aws dynamodb describe-table --region "$AWS_REGION" --table-name "$TF_LOCK_TABLE" --query 'Table.TableStatus'` → `ACTIVE`.

**If you saw `tableName` empty / ValidationException:** Terraform was given `lock_table_name=""` (usually `TF_LOCK_TABLE` unset when using `-var="lock_table_name=$TF_LOCK_TABLE"`). Set `TF_LOCK_TABLE` (or `terraform.tfvars`) and run **`terraform apply`** again — it will **recreate** the DynamoDB table. Ensure every **`backend.hcl`** uses the same `dynamodb_table` name.

---

## Phase 2 — Backend config file for every other stack

Each stack uses S3 backend + DynamoDB lock. Terraform looks for a file named **`backend.hcl`** — the repo only ships **`backend.hcl.example`**, so you must create **`backend.hcl`** once per stack (or copy the same file into every stack folder).

**First time in a stack (e.g. `network`):**

```bash
cd infrastructure/awsdev/us-east-2/network
cp backend.hcl.example backend.hcl
# Edit backend.hcl: set bucket and dynamodb_table to match Phase 1 bootstrap (same values in every stack)
terraform init -backend-config=backend.hcl -reconfigure
```

Example **`backend.hcl`** contents (adjust names):

```hcl
bucket         = "YOUR_STATE_BUCKET_NAME"
key            = "awsdev/us-east-2/STACK_PATH/terraform.tfstate"   # different per stack — see each backend.tf
region         = "us-east-2"
encrypt        = true
dynamodb_table = "YOUR_LOCK_TABLE_NAME"
```

**Pattern for every stack:**

```bash
cd infrastructure/awsdev/us-east-2/<STACK_DIR>
terraform init -backend-config=backend.hcl -reconfigure
terraform plan
terraform apply
```

Copy `backend.hcl` into each stack folder (or use a shared path with `-backend-config=`).

**Stacks and typical `key` values** (must match each folder’s `backend.tf`):

| Folder | State key (in S3) |
|--------|-------------------|
| `account/github-oidc` | `awsdev/us-east-2/account/github-oidc/terraform.tfstate` |
| `network` | `awsdev/us-east-2/network/terraform.tfstate` |
| `common/dns-zone` | `awsdev/us-east-2/common/dns-zone/terraform.tfstate` |
| `common/security-groups` | `awsdev/us-east-2/common/security-groups/terraform.tfstate` |
| `services/backend/ecr` | `awsdev/us-east-2/services/backend/ecr/terraform.tfstate` |
| `services/frontend/ecr` | `awsdev/us-east-2/services/frontend/ecr/terraform.tfstate` |
| `services/backend/ec2` | `awsdev/us-east-2/services/backend/ec2/terraform.tfstate` |
| `services/frontend/ec2` | `awsdev/us-east-2/services/frontend/ec2/terraform.tfstate` |
| `common/alb` | `awsdev/us-east-2/common/alb/terraform.tfstate` |
| `common/route53` | `awsdev/us-east-2/common/route53/terraform.tfstate` |

Use each directory’s `backend.tf` as the source of truth for `key`.

---

## Phase 3 — Recommended Terraform apply order

Apply in this order. After each `apply`, run **`terraform output`** and note values you need for GitHub / DNS.

### 3.1 GitHub OIDC (`account/github-oidc`)

```bash
cd infrastructure/awsdev/us-east-2/account/github-oidc
# create backend.hcl with key for this stack
terraform init -backend-config=backend.hcl -reconfigure
terraform plan
terraform apply
```

**Check:** `terraform output role_arn` → this becomes GitHub secret **`AWS_ROLE_ARN_TO_ASSUME`**.

> OIDC role policy must allow ECR repos you create next and `ssm:SendCommand` on your EC2 instances. If policies are repo-specific, re-apply this stack after ECR/EC2 exist or widen IAM per `account/github-oidc` README.

### 3.2 ECR repositories

```bash
cd infrastructure/awsdev/us-east-2/services/backend/ecr
terraform init -backend-config=backend.hcl -reconfigure && terraform apply

cd ../frontend/ecr
terraform init -backend-config=backend.hcl -reconfigure && terraform apply
```

**Check:** `terraform output repository_name` for each → GitHub variables **`ECR_BACKEND_REPO_NAME`**, **`ECR_FRONTEND_REPO_NAME`**.

### 3.3 Network

```bash
cd infrastructure/awsdev/us-east-2/network
terraform init -backend-config=backend.hcl -reconfigure && terraform apply
```

**Check:** `vpc_id`, `public_subnet_ids` exist in outputs (consumed by later stacks).

### 3.4 DNS hosted zone only

```bash
cd infrastructure/awsdev/us-east-2/common/dns-zone
terraform init -backend-config=backend.hcl -reconfigure
terraform apply -var="domain=$TF_DOMAIN"
```

**Check:** `terraform output name_servers` → **4 NS records**.

### 3.5 Registrar (manual, critical)

At your domain registrar for **`salesnest.org`**:

1. Remove old A/CNAME for apex if any.
2. Set **nameservers** to the **exact** values from `dns-zone` output.

**Check (can take minutes–48h):**

```bash
dig NS salesnest.org +short
# should eventually show the Route 53 delegation
```

**Until delegation works, ACM certificate validation in the ALB step may stay pending.**

### 3.6 Security groups

```bash
cd infrastructure/awsdev/us-east-2/common/security-groups
terraform init -backend-config=backend.hcl -reconfigure
terraform apply   # ensure use_alb = true in tfvars if that’s variable-driven
```

**Check:** ALB SG allows **80** and **443** from the internet (see `modules/aws/security`).

### 3.7 Backend + frontend EC2

```bash
cd infrastructure/awsdev/us-east-2/services/backend/ec2
terraform init -backend-config=backend.hcl -reconfigure && terraform apply

cd ../../frontend/ec2
terraform init -backend-config=backend.hcl -reconfigure && terraform apply
```

**Check:** `terraform output instance_id` for each.

Set GitHub secrets:

- **`BACKEND_INSTANCE_ID`**
- **`FRONTEND_INSTANCE_ID`**

**EC2 must have:** Docker, SSM agent (for GitHub deploy), and IAM instance profile allowing **ECR pull** + **SSM**. If your Terraform module doesn’t install Docker, install it once via SSM:

```bash
aws ssm start-session --target <INSTANCE_ID>
# then on instance: sudo yum install -y docker && sudo systemctl enable --now docker
# (Amazon Linux 2 example; adjust for your AMI)
```

### 3.8 ALB (ACM + listeners)

```bash
cd infrastructure/awsdev/us-east-2/common/alb
terraform init -backend-config=backend.hcl -reconfigure
terraform apply \
  -var="state_bucket_name=$TF_STATE_BUCKET" \
  -var="certificate_domain_name=$TF_DOMAIN" \
  -var="enable_https=true" \
  -var="create_managed_certificate=true"
```

**Checks**

- AWS Console → **EC2 → Load Balancers** → your ALB → **Listeners**: **443** HTTPS + **80** redirect.
- **ACM** → certificate **Issued** (after NS delegation + a few minutes).

```bash
terraform output alb_dns_name
# optional: curl -sI "http://$(terraform output -raw alb_dns_name)"   # expect 301 to https when HTTPS on
```

### 3.9 Route 53 alias to ALB

```bash
cd infrastructure/awsdev/us-east-2/common/route53
terraform init -backend-config=backend.hcl -reconfigure
terraform apply -var="state_bucket_name=$TF_STATE_BUCKET" -var="domain=$TF_DOMAIN"
```

**Check**

```bash
dig A salesnest.org +short
# should show ALB alias resolution (often returns A records managed by Route 53)
curl -sI "https://$TF_DOMAIN"
# expect HTTP/2 200, 307, or 404 from app — not connection refused
```

---

## Phase 4 — Backend environment on EC2 (required for “same as local”)

The GitHub **Deploy** workflow currently passes **`FRONTEND_URL`** into the backend container only. Your backend still needs **database, Supabase keys, API keys**, etc. (same as `backend/.env.example`).

**Recommended:** on the **backend** EC2 instance, create a root-only env file:

```bash
# From your machine — open a shell on the backend instance
aws ssm start-session --target <BACKEND_INSTANCE_ID>
```

On the instance:

```bash
sudo mkdir -p /opt/salesnest
sudo nano /opt/salesnest/backend.env
# Paste production values from backend/.env.example (real keys, not placeholders)
# MUST include at least:
#   FRONTEND_URL=https://salesnest.org
#   DB_MODE, DIRECT_URL or DATABASE_URL, SUPABASE_*, OPENAI_API_KEY, etc.
sudo chmod 600 /opt/salesnest/backend.env
```

**One-time test run (on instance):**

```bash
aws ecr get-login-password --region us-east-2 | sudo docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.us-east-2.amazonaws.com
sudo docker pull <YOUR_BACKEND_ECR_URI>:latest
sudo docker stop backend 2>/dev/null; sudo docker rm backend 2>/dev/null
sudo docker run -d --name backend --restart unless-stopped -p 8000:8000 \
  --env-file /opt/salesnest/backend.env \
  <YOUR_BACKEND_ECR_URI>:latest
curl -sS http://127.0.0.1:8000/health
```

The backend `docker run` in **`.github/workflows/deploy.yml`** (manual deploy) and **`.github/workflows/pr-checks.yml`** (deploy on push to `main`) both pass `--env-file /opt/salesnest/backend.env`, and still set `-e FRONTEND_URL=...` from GitHub **Variables** so that value overrides the same key in the file when both are present. Put `FRONTEND_URL` only in `backend.env` if you prefer a single source of truth and remove the `-e` from those workflows.

---

## Phase 5 — GitHub Actions configuration

### 5.1 Secrets (repository)

| Secret | Value |
|--------|--------|
| `AWS_ROLE_ARN_TO_ASSUME` | IAM role ARN from OIDC stack |
| `BACKEND_INSTANCE_ID` | Backend EC2 instance id |
| `FRONTEND_INSTANCE_ID` | Frontend EC2 instance id |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Same anon key you use locally |

### 5.2 Variables (repository)

| Variable | Example | Why |
|----------|---------|-----|
| `ECR_BACKEND_REPO_NAME` | From Terraform ECR output | Push/pull image name |
| `ECR_FRONTEND_REPO_NAME` | From Terraform ECR output | Push/pull image name |
| `FRONTEND_PUBLIC_URL` | `https://salesnest.org` | Next.js `NEXT_PUBLIC_SITE_URL` / `NEXT_PUBLIC_APP_URL` at build time |
| `API_PUBLIC_URL` | `https://salesnest.org` | Same host; ALB routes `/api/*` to backend → `NEXT_PUBLIC_API_URL` |
| `NEXT_PUBLIC_SUPABASE_URL` | `https://xxx.supabase.co` | Must match Supabase project |

**Important:** With the ALB path rule, the browser should call **`https://salesnest.org/api/...`**, not `http://<ec2-ip>:8000`. So **`API_PUBLIC_URL`** must be **`https://salesnest.org`** (no `/api` suffix in the variable — the app should prefix paths with `/api` as locally, or your code should use `NEXT_PUBLIC_API_URL` as base; if locally it’s `http://localhost:8000` with routes like `/api/foo`, then production base should be `https://salesnest.org` and requests still go to `/api/foo` — **verify** your frontend uses `NEXT_PUBLIC_API_URL` consistently).

Workflow derives WebSocket URL from `API_PUBLIC_URL` (`wss://…`). If voice/WebSockets use a non-`/api` path, you may need extra ALB rules (see [DOMAIN_HTTPS_APPLY.md](./DOMAIN_HTTPS_APPLY.md)).

### 5.3 Run deploy

1. GitHub → **Actions** → **Deploy (manual)** → **Run workflow**.
2. Wait for **Build and Push** + **Deploy Backend** + **Deploy Frontend**.

**Checks**

- Actions all green.
- On frontend EC2: `sudo docker ps` shows `frontend` on 3000.
- On backend EC2: `sudo docker ps` shows `backend` on 8000.

---

## Phase 6 — Supabase / OAuth / Stripe (parity with local)

In **Supabase Dashboard** (Authentication → URL configuration):

- **Site URL:** `https://salesnest.org`
- **Redirect URLs:** include `https://salesnest.org/**` and `https://www.salesnest.org/**` if you use `www`.

For **Google / Slack / other OAuth**, add the same authorized redirect URIs their consoles require (exact paths your app uses).

**Stripe** (if used): webhook endpoint must be a **public HTTPS** URL reachable from Stripe (often `https://salesnest.org/api/...` — confirm your backend route).

---

## Phase 7 — Smoke tests (from your laptop)

Replace `salesnest.org` if needed.

```bash
export SITE=https://salesnest.org

# ALB / TLS
curl -sI "$SITE" | head -5

# HTTP → HTTPS redirect
curl -sI "http://salesnest.org" | head -5

# Backend through ALB (DB check — requires working backend env + DB)
curl -sS "$SITE/api/health/db" | head -c 400; echo

# Frontend (HTML)
curl -sS "$SITE" | head -c 200; echo
```

**Browser**

1. Open `https://salesnest.org`.
2. Open DevTools → **Network**: API calls should go to **`https://salesnest.org/api/...`** (not mixed `http` or raw EC2 IP).
3. **Sign in** with the same method as local; if redirect fails, fix Supabase URLs and OAuth client redirect URIs.

---

## Phase 8 — Troubleshooting quick reference

| Symptom | Likely cause |
|---------|----------------|
| Certificate **Pending validation** | Registrar NS not pointing to Route 53 yet |
| **502** from ALB | Target unhealthy — check EC2 Docker running, security groups, `/health` on backend TG hits port 8000 |
| **CORS** errors | `FRONTEND_URL` on backend must be `https://salesnest.org`; rebuild/restart backend |
| Frontend loads, API **404** on `/api/...` | `NEXT_PUBLIC_API_URL` wrong at **build** time — rebuild frontend with correct `API_PUBLIC_URL` GitHub variable |
| Login redirect loop | Supabase **Site URL** / redirect mismatch with `NEXT_PUBLIC_SITE_URL` |
| Deploy workflow fails ECR | OIDC role policy vs repo names; `ECR_*_REPO_NAME` must match Terraform |
| SSM deploy fails | Instance needs SSM agent + IAM + correct **instance id** secret |

---

## Related docs

- [DOMAIN_HTTPS_APPLY.md](./DOMAIN_HTTPS_APPLY.md) — TLS + DNS + GitHub vars summary  
- [CUSTOM_DOMAIN.md](./CUSTOM_DOMAIN.md) — DNS vs ports vs Nginx (ALB replaces Nginx on EC2 for this setup)  
- `infrastructure/awsdev/us-east-2/account/github-oidc/README.md` — OIDC role  

---

## Command cheat sheet (copy-paste)

```bash
# Verify AWS identity
aws sts get-caller-identity

# One stack lifecycle
cd infrastructure/awsdev/us-east-2/<STACK>
terraform init -backend-config=backend.hcl -reconfigure
terraform plan
terraform apply

# DNS delegation
dig NS salesnest.org +short

# App smoke
curl -sI https://salesnest.org
curl -sS https://salesnest.org/api/health/db
```

After everything above, your production flow should mirror local: **Next.js** + **FastAPI** + **Supabase**, with TLS and DNS on **`https://salesnest.org`**.

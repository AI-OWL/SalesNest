# Database, storage, secrets, and GCP — how everything is connected

This guide follows the wires: how the API reaches Postgres, how files reach Cloud Storage, how secrets reach a running container, and how a `git push` becomes a running VM.

Quick facts:

| Thing | Value |
|---|---|
| Database | **Supabase Postgres** (also provides Auth and pgvector). Not Cloud SQL. |
| GCP project | `salesnest-f1d64` |
| Region the app runs in | `us-east4` |
| Compute | Managed Instance Groups (MIGs) of Debian VMs, each running one Docker container |
| Images | Artifact Registry `us-east4-docker.pkg.dev/salesnest-f1d64/salesnest-dev-<service>/<service>` |
| Secrets | GCP Secret Manager, names `salesnest-dev-<ENV_NAME>` |
| Files | GCS buckets `salesnest-dev-training-recordings`, `salesnest-dev-deal-feed` |
| Infra as code | Terraform under `infrastructure/gcpdev/` (+ shared `infrastructure/modules/gcp/`) |
| CI/CD | GitHub Actions: `.github/workflows/pr-checks.yml` (CI + auto deploy on `main`), `deploy-gcp.yml` (manual deploy), `gcp-load-secrets.yml` (manual secret sync) |
| Legacy | `infrastructure/awsdev/` and `deploy.yml` (AWS EC2/ECR). Kokoro TTS and course-video jobs still reference AWS. Don't add new things there. |

---

## Part A — The database

### 1. How the API connects to Postgres

All of it is in `apps/api/app/core/database.py`. At import time it picks a URL:

```text
DB_MODE=local     → DATABASE_URL                              (your own Postgres)
DB_MODE=supabase  → 1. DIRECT_URL  (converted to postgresql+psycopg2://)   ← what we use
                    2. DATABASE_URL, if it doesn't point at localhost
                    3. built from SUPABASE_URL + SUPABASE_DB_PASSWORD
                    4. DATABASE_URL as a last resort
```

Then it builds **one SQLAlchemy engine per process**:

```python
engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,     # test each connection before use (drops dead ones silently)
    pool_recycle=200,       # recycle connections older than 200 s (poolers kill idle ones)
    pool_size=settings.DB_POOL_SIZE,        # default 5
    max_overflow=settings.DB_MAX_OVERFLOW,  # default 5
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
```

Driver: **psycopg2 (synchronous)**. That's why routes must not run DB work directly on the async event loop (see [01_BACKEND.md §2](01_BACKEND.md#three-rules-that-will-save-you-bugs)).

If the URL still looks like the `.env.example` placeholder, `db_config_check.py` logs a clear `[Database] ...` error at startup. Look for that first.

### 2. Supabase connection strings (which port?)

Supabase gives you several URLs. The one in `DIRECT_URL` should be a **pooler** URL (IPv4-friendly):

| Kind | Host / port | Notes |
|---|---|---|
| Session pooler | `aws-0-<region>.pooler.supabase.com:5432` | Holds a real connection per client. **Low cap (~15 per project).** The code warns if pool size + overflow > 12. |
| Transaction pooler | `...pooler.supabase.com:6543` | Shares connections between transactions. Scales better. Advisory locks are transaction-scoped in our code so they work here. |
| Direct | `db.<ref>.supabase.co:5432` | IPv6 only on many plans. Often fails from laptops/VMs without IPv6. |

Connection math to keep in your head:

```text
total connections ≈ number_of_VMs × (DB_POOL_SIZE + DB_MAX_OVERFLOW) + pools in other processes + your SQL client
                  ≈ 2–3 backend VMs × 10 = 20–30   → too many for the session pooler
```

If you see `remaining connection slots are reserved` / `too many connections` / `MaxClientsInSessionMode`, this is the cause. Fix: lower pool size, or use the transaction pooler (6543).

Passwords with special characters (`@`, `#`, `/`) must be **URL-encoded** inside `DIRECT_URL`.

### 3. Sessions in code

```python
# In a route — one session per request, closed automatically
from app.database import get_db
def route(db: Session = Depends(get_db)): ...

# Anywhere else — commits on success, rolls back on error, always closes
from app.database import get_db_session
with get_db_session() as db:
    ...
```

Both call `apply_tenant_guc(db)` which runs `SELECT set_config('app.current_org_id', '<org>', true)` so Postgres row-level-security policies can filter by tenant. The org id comes from `AuthContext` (stored in a context variable by `set_current_org_id`). This is **defense in depth** — your queries must still filter by `org_id` themselves.

### 4. The Supabase Python clients (auth only)

`database.py` also creates `supabase` (anon key) and `supabase_admin` (service-role key) clients. Use them **only for Auth operations** (sign-up, sign-in, admin user management). Read and write data through SQLAlchemy. The service-role key bypasses RLS — never send it to the browser.

### 5. Schema changes (migrations)

- There is **no Alembic** and **no `create_all()`**. Models in `app/models/` only describe tables; they don't create them.
- Schema lives as SQL files in `apps/api/migrations/` (and older ones in `apps/api/sql/`).
- To change schema:
  1. Write `apps/api/migrations/<descriptive_name>.sql`. Make it **idempotent** (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, `CREATE INDEX IF NOT EXISTS`) and forward-only.
  2. Update the SQLAlchemy model.
  3. Apply to the dev database: `psql "$DIRECT_URL" -f apps/api/migrations/<file>.sql`, or paste into the Supabase SQL editor.
  4. Ship code that reads the new column **after** (or together with) applying the migration. Code that queries a missing column fails with `UndefinedColumn`.
- Ask your lead which databases (dev / prod) need the migration and who applies it.

### 6. pgvector

RAG embeddings are stored in `onboarding_rag_chunks.embedding vector(1536)` (see `migrations/onboarding_rag.sql`). The `vector` extension must be enabled in Supabase. Similarity search is raw SQL in `app/features/onboarding_rag/vector_store.py`.

### 7. Looking at the data yourself

- **Supabase dashboard → Table editor / SQL editor** (ask for access).
- **psql:** `psql "$DIRECT_URL"` then `\dt` (tables), `\d profiles` (columns), `SELECT ... LIMIT 20;`.
- Be careful: dev data is real-ish customer data. Read freely; write only when you know what you're doing; never `DELETE`/`UPDATE` without a `WHERE` you've tested as a `SELECT` first.

---

## Part B — Google Cloud

### 8. The request path in the cloud

```text
User ──HTTPS──► Global HTTPS Load Balancer  (infrastructure/modules/gcp/lb)
                   │  URL map:
                   │    /api/*    → backend service  → MIG salesnest-dev-backend    (port 8000, health GET /health)
                   │    /voice/*  → voice service    → MIG salesnest-dev-voice-agent (port 8080, health GET /health)
                   │    else      → frontend service → MIG salesnest-dev-frontend   (port 3000, health GET /)
                   ▼
            VM (Debian) ── docker run salesnest-dev-<service> ── your app
```

- Backend MIG: min 2, max 3 VMs (`e2-small` by default), autoscale on CPU 70% / memory 75%. Health check starts after 600 s and needs 5 failures in a row to mark a VM unhealthy.
- Frontend MIG: min 2. Voice-agent MIG: min 1.
- Public health check through the LB: `https://<domain>/api/v1/health` (not `/health` — that path would go to the frontend).

### 9. What happens when a VM boots (the startup script)

Defined once in `infrastructure/modules/gcp/compute/main.tf`. In order:

1. Install Docker, curl, jq.
2. Get an access token for the VM's **service account** from the metadata server (`http://metadata.google.internal/...`). No key files anywhere.
3. `docker login` to Artifact Registry with that token.
4. Write `/opt/salesnest/app.env`:
   - plain env vars from Terraform (`app_env_vars`: `DEBUG`, `FRONTEND_URL`, `DB_MODE`, `SUPABASE_URL`, `LIVEKIT_URL`, …, plus `GCS_*_BUCKET`)
   - **each secret** fetched from Secret Manager (`salesnest-dev-<NAME>`, latest version), 3 retries each
5. `docker pull` the image (5 retries).
6. `docker run -d --name salesnest-dev-<service> --restart unless-stopped -p PORT:PORT --env-file /opt/salesnest/app.env IMAGE`.
7. Install the Google Ops Agent (memory metrics).

Everything is logged to `/var/log/salesnest-startup.log` and the serial console. **Secrets are read only at boot.** Changing a secret has no effect until the VMs are replaced.

### 10. Service accounts and permissions (IAM)

Each MIG has its own VM service account (`<name>-vm@...`) with:

| Role | Why |
|---|---|
| `artifactregistry.reader` | Pull images |
| `secretmanager.secretAccessor` | Read secrets at boot |
| `logging.logWriter`, `monitoring.metricWriter` | Send logs and metrics |
| `storage.objectAdmin` on the two buckets (backend only) | Read/write recordings and media |

GitHub Actions talks to GCP through **Workload Identity Federation (OIDC)** — GitHub proves "I am workflow X in repo Y" and GCP hands it a short-lived token for the deploy service account. No JSON keys are stored in GitHub. Config: repo variables `GCP_WORKLOAD_IDENTITY_PROVIDER`, `GCP_DEPLOY_SERVICE_ACCOUNT`; Terraform in `infrastructure/gcpdev/us-east5/account/github-oidc/`.

### 11. Cloud Storage (GCS)

Used by `app/features/training/recordings.py` (call recordings) and `app/features/deal_feed/media.py` (Flock photos/videos).

```text
resolve store:
  GCS_RECORDINGS_BUCKET set?           → use that bucket
  else running on a GCP VM?            → use salesnest-dev-training-recordings
     (on_gcp_vm() asks the metadata server; a laptop gets no answer)
  else                                 → local disk: apps/api/storage/...
```

- The code uses `google.cloud.storage.Client()` with **Application Default Credentials**. On a VM that's the VM service account automatically. On a laptop it would be your `gcloud auth application-default login` user — but normally you just use local disk.
- Buckets are **private** (public access prevention enforced). The browser never reads GCS directly; the API downloads the object (`blob.download_as_bytes()`) and serves it from an authenticated endpoint.
- The container's disk is wiped on every deploy, so anything that must survive goes to GCS or Postgres, never to local files on a VM.

### 12. Terraform layout

```text
infrastructure/
  modules/gcp/            Reusable building blocks
    compute/              Service account + instance template + MIG + autoscaler + startup script
    lb/                   Global HTTPS LB, URL map, backend services, certs
    network/              VPC, subnet, firewall
    artifact-registry/    Docker repos
    secrets/              Empty Secret Manager containers
    github-oidc/          Workload Identity for GitHub Actions
  gcpdev/
    us-east4/             ← where the app runs
      network/  common/artifact-registry/  common/lb/  common/dns/
      services/backend/  services/frontend/  services/voice-agent/
    us-east5/             account/github-oidc, common/secrets, and other stacks
```

- Each folder is its own Terraform "stack" with state in a GCS bucket (`backend.hcl`). Stacks read each other's outputs with `terraform_remote_state` (e.g. `lb` reads the MIGs from `services/*`).
- `terraform.tfvars` and `backend.hcl` are **gitignored** — copy from the `.example` files; get real values from your lead.
- Typical change: `cd infrastructure/gcpdev/us-east4/services/backend && terraform init -backend-config=backend.hcl && terraform plan`. **Never `apply` without review.** Changing the instance template causes a rolling replacement of VMs.

---

## Part C — Secrets and environment variables

### 13. Where each kind of config lives

| Kind | Local | Cloud |
|---|---|---|
| API secrets (`OPENAI_API_KEY`, `DIRECT_URL`, `SUPABASE_JWT_SECRET`, …) | `apps/api/.env` | GitHub repo **secret** → copied by the manual "GCP load secrets" workflow → Secret Manager `salesnest-dev-<NAME>` → read by VM at boot |
| API non-secret settings (`DEBUG`, `FRONTEND_URL`, `LIVEKIT_URL`, …) | `apps/api/.env` | Terraform `app_env_vars` in `services/backend/terraform.tfvars` |
| Frontend `NEXT_PUBLIC_*` | `frontend/.env.local` | GitHub repo **variables/secrets** → Docker `--build-arg` at **build time** |
| Voice worker | `apps/voice-agent/.env` | Same Secret Manager pattern, `services/voice-agent` stack |

The current list of secrets synced to Secret Manager is the `secret_env_var_names` list in `infrastructure/gcpdev/us-east4/services/backend/main.tf` and the `SECRET_NAMES` list in `.github/workflows/gcp-load-secrets.yml`. Those two lists **must match**. Terraform refuses if a key appears in both `app_env_vars` and the secrets list.

See also [`../SECRETS.md`](../SECRETS.md).

### 14. Adding a new secret, step by step

1. Add the field to `Settings` in `apps/api/app/core/config.py` (default `""`).
2. Add a fake value to `apps/api/.env.example`, the real one to your `apps/api/.env`.
3. Add the name to `secret_env_var_names` in `infrastructure/gcpdev/us-east4/services/backend/main.tf` and to the secrets module's `secret_names` (so the empty container exists).
4. Add it to **both** `SECRET_NAMES` arrays and the `env:` block in `.github/workflows/gcp-load-secrets.yml`.
5. Add the value as a GitHub repository secret.
6. Terraform apply (secrets stack, then backend stack) — usually done by the lead.
7. Run the **"GCP load secrets (manual)"** workflow on `main`, typing `LOAD`.
8. Roll the backend MIG (deploy, or `gcloud compute instance-groups managed rolling-action replace ...`) so VMs re-read secrets.

Values must be **single-line** (the env-file format can't hold newlines). Base64-encode multi-line values like private keys.

### 15. Rotating an existing secret

Update it in GitHub → run "GCP load secrets (manual)" → roll the MIG. Skipping the roll is the #1 reason "I changed the key but it still fails".

---

## Part D — From `git push` to running in GCP

```text
git push (any branch) / open PR
      │
      ▼
.github/workflows/pr-checks.yml  "Pipeline"
  frontend-lint, frontend-build, backend-lint (black, isort), backend-test (pytest + import check),
  docker-backend, docker-frontend, docker-voice-agent (build only), terraform-validate
      │
      ▼
  "CI — all checks passed"  (required for merge)
      │  only on push to main
      ▼
  deploy-gcp-backend / deploy-gcp-frontend / deploy-gcp-voice-agent   (in parallel)
    1. auth to GCP via OIDC
    2. docker build --platform linux/amd64 → tag :<git sha> and :latest
    3. docker push to Artifact Registry
    4. gcloud compute instance-groups managed rolling-action replace <mig>
         --max-surge=3 --max-unavailable=0
       → new VMs boot (startup script pulls image, reads secrets), pass health check,
         then old VMs are removed. Zero downtime if health checks pass.
```

- The manual **"Deploy (GCP)"** workflow (`deploy-gcp.yml`) does the same, waits for the MIG to become stable, then smoke-tests `API_PUBLIC_URL/api/v1/health` and the site root.
- Because the backend health check waits 600 s before judging, a full backend roll takes several minutes. During it, the LB may briefly return 502/503 — `authFetch` retries GETs for that reason.
- **Rollback:** re-run the deploy workflow from an older commit (Actions → Deploy (GCP) → Run workflow on that ref), or revert the commit on `main` and let the pipeline redeploy.

---

## Part E — Handy commands (need `gcloud` + access)

```bash
gcloud config set project salesnest-f1d64

# What VMs exist and are they healthy?
gcloud compute instance-groups managed list-instances salesnest-dev-backend --region us-east4
gcloud compute backend-services get-health <backend-service-name> --global

# SSH into one VM (IAP / OS Login permissions required)
gcloud compute ssh <instance-name> --zone us-east4-a

# On the VM
sudo docker ps
sudo docker logs --tail 200 -f salesnest-dev-backend
sudo cat /var/log/salesnest-startup.log
sudo cat /opt/salesnest/app.env | cut -d= -f1      # list env NAMES only — never print values

# Secrets
gcloud secrets list --filter="name~salesnest-dev-"
gcloud secrets versions list salesnest-dev-OPENAI_API_KEY

# Force VMs to re-read secrets / re-pull image
gcloud compute instance-groups managed rolling-action replace salesnest-dev-backend \
  --region us-east4 --max-surge=3 --max-unavailable=0

# Images
gcloud artifacts docker images list us-east4-docker.pkg.dev/salesnest-f1d64/salesnest-dev-backend/backend --limit 5
```

Logs are also in **Cloud Console → Logging → Logs Explorer** (filter by resource "VM Instance" and the instance name, or search for a correlation id).

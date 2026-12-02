# Adaptive Review — rollout

## Feature flags

| Flag | Default | Effect |
|---|---|---|
| `ADAPTIVE_REVIEW_ENABLED` | `false` | Hub + session APIs; FE shows disabled state when false |
| `LLM_GRADING_ENABLED` | `true` | Free-text / remediation LLM; falls back to deterministic |
| `AUTO_APPROVE_LLM_QUESTIONS` | `false` | LLM questions go to admin queue when false |
| `ADAPTIVE_REVIEW_NOTIFICATIONS_ENABLED` | `false` | Nudge enqueue + dispatch |
| `ADAPTIVE_REVIEW_SCHEDULER_ENABLED` | `false` | In-process hourly job loop |

## Where to set flags

| Environment | Where |
|---|---|
| Local | `apps/api/.env` (gitignored) |
| GCP prod/dev | Backend `terraform.tfvars` → `app_env_vars` (see `infrastructure/gcpdev/*/services/backend/terraform.tfvars.example`), then terraform apply + MIG roll / VM restart so `/opt/salesnest/app.env` is rewritten |
| Job token | Prefer GCP Secret Manager as `ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN`, not plain tfvars |

**Dev GCP status (2026-12-01):** both `salesnest-dev-backend` VMs were hot-patched with Adaptive Review flags (`ADAPTIVE_REVIEW_ENABLED=true`, etc.). Secret `salesnest-dev-ADAPTIVE_REVIEW_INTERNAL_JOB_TOKEN` exists. `ar_*` tables already present on the Supabase DB. **You still must deploy a backend image that includes `/api/practice/*`** — the currently running `:latest` image does not expose those routes yet. Hot-patched env is wiped on MIG recreate unless `app_env_vars` is added to the real (gitignored) `terraform.tfvars` before the next apply/roll.

Frontend does **not** need a flag — it follows `/api/practice/hub.enabled`.

## Cohort plan

1. **Internal** — enable `ADAPTIVE_REVIEW_ENABLED` for SalesNest staff org; seed content already applied.
2. **Pilot org (5–10%)** — watch: session start→complete rate, accuracy by format, LLM cost / active user, backlog days.
3. **Expand** — turn on notifications for opt-in users; keep `AUTO_APPROVE_LLM_QUESTIONS=false`.

## Metrics to watch

- 7-day return-to-practice rate  
- Item retention proxy: mean `p_recall` at day 7 among reviewed items  
- Answer key leakage: zero (asserted in tests)  
- LLM spend vs `LLM_DAILY_BUDGET_USD_PER_USER`  
- Question flags (`too_easy` / `too_hard`) in admin analytics  

## Rollback

1. Set `ADAPTIVE_REVIEW_ENABLED=false` (and scheduler/notifications off).  
2. Hub hides; APIs return 403.  
3. Tables remain; no destructive migration required.  

## Cloud Scheduler (optional)

Point OIDC or `X-Internal-Job-Token` at:

- `POST /api/internal/adaptive-review/jobs/schedule-notifications` (hourly)  
- `POST /api/internal/adaptive-review/jobs/recompute-mastery` (nightly)  
- `POST /api/internal/adaptive-review/jobs/generate-missing-questions` (nightly)  
- `POST /api/internal/adaptive-review/jobs/course-checkin-scheduler` (nightly)  
- `POST /api/internal/adaptive-review/jobs/dispatch-notifications` (hourly)  

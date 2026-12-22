# SalesNest

SalesNest is an AI-powered sales training platform. Reps practice realistic buyer conversations, complete Hatch learning modules, and managers get analytics on skill gaps. The product connects to CRMs and (roadmap) workspace tools like Slack and Gmail for coaching signals.

This repository is a **monorepo**: web app, API, shared packages, and infrastructure live together so we can split into microservices later without rewriting everything.

---

## Who this repo is for

| Role | You will mostly work in |
|------|-------------------------|
| Frontend engineer | `frontend/` |
| Backend engineer | `apps/api/` |
| Platform / DevOps | `infrastructure/`, `.github/workflows/` |
| ML / agent engineer | `apps/ai-orchestrator/`, `apps/mcp-data-services/` (scaffolds) |

---

## What the system does (high level)

1. **Reps** log in (Supabase Auth), run **voice or text training** with AI buyer personas, and complete **Hatch** courses.
2. **Admins** configure Company Information, courses, teams, and CRM connections (HubSpot, Salesforce, etc.).
3. The **API** (`apps/api`) handles auth, business logic, WebSockets, and integrations.
4. The **frontend** (`frontend`) is the Next.js app reps and admins use in the browser.
5. **Postgres** (Supabase) stores profiles, sessions, courses, CRM connections, and analytics.

Roadmap: **workspace watch** (Flow B) will ingest Slack/Gmail activity, detect skill gaps, and notify admins to create training modules.

---

## Repository map

```text
SalesNest/
├── frontend/                 # Next.js 14 web application
├── apps/
│   ├── api/                  # FastAPI — main REST + WebSocket API
│   ├── training-hub/         # Predefined training scenarios (mounted by API)
│   ├── hubspot/              # HubSpot developer project
│   ├── ingestion-worker/     # Background workspace sync jobs
│   ├── mcp-data-services/    # MCP tool servers
│   └── ai-orchestrator/      # LangGraph workflows
├── Makefile                  # make setup | make dev (API + frontend)
├── infrastructure/           # Terraform / AWS
└── package.json              # npm run dev → make dev
```

Deeper detail: [`MONOREPO.md`](MONOREPO.md) and each folder’s `README.md`.

---

## Prerequisites

Install these before your first run:

| Tool | Version | Used for |
|------|---------|----------|
| **Node.js** | 20.x LTS | Frontend, npm workspaces |
| **npm** | 9+ | Install JS dependencies |
| **Python** | 3.11+ | API |
| **make** | any recent | Local dev (`make dev`, `make setup`) |
| **[uv](https://docs.astral.sh/uv/)** | optional | Faster Python install (`apps/api` auto-detects) |

You also need:

- A **Supabase** project (auth + Postgres), or local auth mode for UI-only dev
- **API keys** in `apps/api/.env` (OpenAI, etc.) — copy from `apps/api/.env.example`

**Secrets:** never commit `.env` or `.env.local`. See [`docs/SECRETS.md`](docs/SECRETS.md).

Optional: Docker, AWS CLI (deploy).

---

## First-time setup (full stack)

From the **repository root**:

```bash
git clone <repo-url> SalesNest
cd SalesNest
make setup
cp apps/api/.env.example apps/api/.env              # add your secrets here
cp frontend/.env.local.example frontend/.env.local  # add Supabase keys here
```

Do **not** commit `.env` or `.env.local` — see [`docs/SECRETS.md`](docs/SECRETS.md).

`make setup` installs frontend npm deps and Python API deps (uses **uv** when installed, otherwise venv + pip).

---

Step-by-step local guide (env files, landing orb, troubleshooting): [`docs/LOCAL_SETUP.md`](docs/LOCAL_SETUP.md).

## Running locally (daily dev)

**One command — API + frontend:**

```bash
make dev
# or: npm run dev
```

| Service | URL |
|---------|-----|
| Frontend | http://localhost:3000 |
| API | http://localhost:8000 |
| API docs | http://localhost:8000/docs |

**Run separately:**

```bash
make dev-backend    # API only (uses apps/api/Makefile)
make dev-frontend   # Next.js only
```

Backend quick start from `apps/api/`:

```bash
make install   # uv or pip
make dev       # uvicorn with reload
```

### Verify it works

1. Open http://localhost:3000 and sign in (or use local auth mode).
2. Open http://localhost:8000/health — should return healthy status when DB is configured.
3. Browser network calls should go to `NEXT_PUBLIC_API_URL` (localhost:8000).

---

## Shared TypeScript types

Workspace and admin-alert types live in `frontend/src/types/`:

```typescript
import type { AdminAlertWire } from '@/types/shared'
```

---

## Tests and quality checks

| Check | Command |
|-------|---------|
| Frontend lint | `npm run lint:frontend` |
| Frontend build | `npm run build:frontend` |
| API tests | `npm run test:api` (needs `apps/api` venv + env vars) |
| Local CI-style check | `./ci-check.sh` |

GitHub Actions runs the same checks on pull requests (see `.github/workflows/pr-checks.yml`).

---

## Deployment (overview)

- **CI/CD:** push to `main` triggers build and deploy via GitHub Actions (ECR + EC2).
- **Docker:** `apps/api/Dockerfile`, `frontend/Dockerfile`.
- **Infra:** `infrastructure/` (Terraform).

Production URLs and secrets are configured in GitHub repository variables/secrets, not in this README.

---

## Common issues

| Problem | What to check |
|---------|----------------|
| Frontend cannot reach API | `NEXT_PUBLIC_API_URL=http://localhost:8000`, API running on 8000 |
| API DB errors | `apps/api/.env` `DIRECT_URL` / `DATABASE_URL`, Supabase pooler URL |
| Type import errors | Use `@/types/shared` or `@/types/workspace-watch` |
| Old `backend/` path | Code moved to `apps/api/` — see [`backend/README.md`](backend/README.md) |
| Port already in use | Stop other uvicorn/next processes or change ports |

---

## Documentation index

| Document | Contents |
|----------|----------|
| [`docs/LOCAL_SETUP.md`](docs/LOCAL_SETUP.md) | **Local servers, env files, landing orb** |
| [`docs/SECRETS.md`](docs/SECRETS.md) | **Env vars & GitHub secrets — read before pushing** |
| [`docs/ADAPTIVE_REVIEW_SPEC.md`](docs/ADAPTIVE_REVIEW_SPEC.md) | Adaptive knowledge testing / spaced review |
| [`docs/REPO_AUDIT.md`](docs/REPO_AUDIT.md) | Integration map for adaptive review |
| [`docs/DECISIONS.md`](docs/DECISIONS.md) | Adaptive review ADRs / deviations |
| [`docs/SRS_SIMULATION.md`](docs/SRS_SIMULATION.md) | Half-life scheduler simulation summary |
| [`docs/ROLLOUT.md`](docs/ROLLOUT.md) | Adaptive review flag rollout / rollback |
| [`frontend/README.md`](frontend/README.md) | Web app setup and structure |
| [`apps/api/README.md`](apps/api/README.md) | API setup, Docker, tests |
| [`apps/README.md`](apps/README.md) | All deployable apps |

### Adaptive practice (quick start)

```bash
# API
cd apps/api
PYTHONPATH=. python scripts/apply_adaptive_review_migration.py --apply
PYTHONPATH=. python scripts/seed_adaptive_review.py --apply
# set ADAPTIVE_REVIEW_ENABLED=true in apps/api/.env
make -C apps/api test   # includes tests/features/adaptive_review

# FE — Practice Hub at /practice ; admin queue at /hatch/admin/practice/questions
```

---

## License and support

Internal AIOWL / SalesNest project. For access to Supabase, API keys, and deploy credentials, contact your team lead.

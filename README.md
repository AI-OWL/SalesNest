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
2. **Admins** configure Company DNA, courses, teams, and CRM connections (HubSpot, Salesforce, etc.).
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
│   └── api/                  # FastAPI — main REST + WebSocket API (run this for backend)
│   ├── ingestion-worker/     # (scaffold) background sync jobs
│   ├── mcp-data-services/    # (scaffold) MCP tool servers
│   └── ai-orchestrator/      # (scaffold) LangGraph workflows
├── packages/
│   └── ts-types/             # @salesnest/ts-types — shared TypeScript types
├── infrastructure/           # Terraform / AWS
├── backend/                  # Legacy path → use apps/api instead
├── MONOREPO.md               # Architecture and dependency rules
└── package.json              # Root dev scripts (install, dev, test)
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
| **Git** | any recent | Clone repo |

You also need:

- A **Supabase** project (auth + Postgres), or local auth mode for UI-only dev
- **API keys** in `apps/api/.env` (OpenAI, etc.) — see `apps/api/.env.example`

Optional: Docker, AWS CLI (deploy), `make` (shortcut in `apps/api`).

---

## First-time setup (full stack)

Run from the **repository root** unless a step says otherwise.

### 1. Clone and install JavaScript dependencies

```bash
git clone <repo-url> SalesNest
cd SalesNest
npm run install:all
```

This installs root and frontend dependencies. The frontend links `@salesnest/ts-types` from `packages/ts-types` automatically.

### 2. Configure the API

```bash
cd apps/api
python3 -m venv venv
source venv/bin/activate          # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # then edit .env with your secrets
```

Required variables are documented in [`apps/api/.env.example`](apps/api/.env.example). At minimum for local dev: `DATABASE_URL` or `DIRECT_URL`, `SUPABASE_*`, `OPENAI_API_KEY`.

### 3. Configure the frontend

```bash
cd frontend
cp .env.local.example .env.local
```

Minimum for local dev with Supabase:

```env
NEXT_PUBLIC_API_URL=http://localhost:8000
NEXT_PUBLIC_WS_URL=ws://localhost:8000
NEXT_PUBLIC_SUPABASE_URL=<your-project-url>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<your-anon-key>
```

For UI-only dev without Supabase, see [`frontend/README.md`](frontend/README.md) (local auth mode).

### 4. Install Python API dependencies from root (optional shortcut)

```bash
npm run install:backend
```

---

## Running the application (daily dev)

### Option A — API and frontend together (recommended)

From repo root:

```bash
npm run dev
```

- Frontend: http://localhost:3000  
- API: http://localhost:8000  
- API docs: http://localhost:8000/docs  

### Option B — Run separately (two terminals)

**Terminal 1 — API**

```bash
cd apps/api
source venv/bin/activate
uvicorn main:app --reload --port 8000
# or: make run-dev
```

**Terminal 2 — Frontend**

```bash
npm run dev:frontend
```

### Verify it works

1. Open http://localhost:3000 and sign in (or use local auth mode).
2. Open http://localhost:8000/health — should return healthy status when DB is configured.
3. Browser network calls should go to `NEXT_PUBLIC_API_URL` (localhost:8000).

---

## Shared TypeScript types

The package **`@salesnest/ts-types`** lives in `packages/ts-types/`. The frontend depends on it via a local `file:` link in `frontend/package.json`.

```typescript
import type { AdminAlertWire } from '@salesnest/ts-types'
```

After pulling changes that touch types:

```bash
cd frontend && npm install    # refreshes the local types package link
```

Details: [`packages/ts-types/README.md`](packages/ts-types/README.md).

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
| `Module not found: @salesnest/ts-types` | Run `cd frontend && npm install` |
| Old `backend/` path | Code moved to `apps/api/` — see [`backend/README.md`](backend/README.md) |
| Port already in use | Stop other uvicorn/next processes or change ports |

---

## Documentation index

| Document | Contents |
|----------|----------|
| [`MONOREPO.md`](MONOREPO.md) | Monorepo rules and service diagram |
| [`frontend/README.md`](frontend/README.md) | Web app setup and structure |
| [`apps/api/README.md`](apps/api/README.md) | API setup, Docker, tests |
| [`apps/README.md`](apps/README.md) | All deployable apps |
| [`packages/README.md`](packages/README.md) | Shared libraries |

---

## License and support

Internal AIOWL / SalesNest project. For access to Supabase, API keys, and deploy credentials, contact your team lead.

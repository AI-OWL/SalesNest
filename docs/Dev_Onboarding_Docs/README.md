# SalesNest onboarding — start here

This folder is the guided tour for a new full-stack / AI engineer. Read it in order on day one, then keep it open as a lookup table.

| # | Guide | Read it when |
|---|-------|--------------|
| 1 | [01_BACKEND.md](01_BACKEND.md) | You touch the FastAPI API (`apps/api`) |
| 2 | [02_FRONTEND.md](02_FRONTEND.md) | You touch the Next.js app (`frontend`) |
| 3 | [03_AI_RAG_VOICE.md](03_AI_RAG_VOICE.md) | You touch prompts, LLM calls, RAG, LangGraph, MCP, or the voice bot |
| 4 | [04_DATABASE_AND_GCP.md](04_DATABASE_AND_GCP.md) | You need to know how the DB, storage, secrets, and deploys are wired |
| 5 | [05_DEBUGGING_PLAYBOOK.md](05_DEBUGGING_PLAYBOOK.md) | Something is broken, slow, or down |

Existing deep-dives you will be pointed to from these guides:

- [`../ENGINEERING.md`](../ENGINEERING.md) — coding standards (the "rules of the house")
- [`../LOCAL_SETUP.md`](../LOCAL_SETUP.md) — first-time setup and env files
- [`../VOICE_AGENT_ARCHITECTURE.md`](../VOICE_AGENT_ARCHITECTURE.md) — the voice bot end to end
- [`../SECRETS.md`](../SECRETS.md) — which secret lives where
- [`../PRODUCT.md`](../PRODUCT.md), [`../PRODUCT_LANGUAGE.md`](../PRODUCT_LANGUAGE.md) — what the product is and the words we use

---

## 1. What SalesNest is, in one paragraph

SalesNest is a sales-training platform. **Reps** practice phone calls against an **AI prospect** (voice bot), take **Hatch** courses (AI-generated lessons, quizzes, assessments), and get scored. **Managers / Admins / Owners** configure **Company Information** (the company's products, pitch, ICP), build courses, and read analytics. The AI is everywhere: it writes lessons, plays the customer on calls, grades calls, fills onboarding forms from uploaded documents (RAG), and summarizes news (Pulse).

---

## 2. The whole system on one page

```text
                         Browser (rep / admin)
                                 │
                                 ▼
             ┌────────────── GCP HTTPS Load Balancer ──────────────┐
             │   /api/*  → backend VMs       /voice/* → voice VMs   │
             │   everything else → frontend VMs                     │
             └──────────────────────────────────────────────────────┘
                 │                    │                       │
                 ▼                    ▼                       ▼
        frontend (Next.js 14)   apps/api (FastAPI)      apps/voice-agent
        port 3000               port 8000               (LiveKit worker, :8080 health)
                                   │   │   │                  │
             ┌─────────────────────┘   │   └──────────┐       │ WebRTC audio
             ▼                         ▼              ▼       ▼
     Supabase Postgres          OpenAI / Gemini /   LiveKit Cloud (audio rooms)
     (+ pgvector, + Auth)       Perplexity / Serper  Deepgram (speech-to-text)
             │
     GCS buckets (recordings, Flock media)   GCP Secret Manager (API keys)
```

Code that runs **inside** the API process but lives in sibling folders:

- `apps/training-hub/` — the built-in practice-call scenario catalog (`import training_hub`)
- `apps/ai-orchestrator/` — LangGraph graphs + Hatch lesson generators (`import hatch`, `import graph`)

They are put on `sys.path` by `apps/api/app/bootstrap_paths.py`, so they are libraries of the API, not separate servers.

---

## 3. Repository map

```text
SalesNest/
├── frontend/                  Next.js 14 app (App Router, React Query, Zustand, Tailwind)
├── apps/
│   ├── api/                   FastAPI — ALL business logic, DB access, LLM calls
│   │   ├── main.py            Entry point: middleware + mounts every feature router
│   │   ├── app/core/          config.py (env vars), database.py (DB engine), logging
│   │   ├── app/features/      One folder per product area (routes → service → models)
│   │   ├── app/models/        SQLAlchemy table classes
│   │   ├── app/prompts/       Jinja prompt templates (prompts are code)
│   │   ├── app/llm_guardrails/, app/ai_harness/   Safety checks on AI output
│   │   ├── app/voice/         Voice persona, prompts, LiveKit token routes
│   │   ├── migrations/, sql/  Hand-applied SQL migrations (no Alembic)
│   │   └── tests/             pytest
│   ├── ai-orchestrator/       LangGraph graphs, Hatch lesson generators
│   ├── voice-agent/           LiveKit worker: speech-to-text → LLM → text-to-speech
│   ├── training-hub/          Scenario catalog (data + prompt builder)
│   ├── mcp-data-services/     MCP tool servers (HubSpot, Salesforce, Gmail, Slack…)
│   ├── ingestion-worker/      Workspace sync worker (scaffold)
│   └── course-video-remotion/ Course video rendering
├── infrastructure/
│   ├── gcpdev/                CURRENT cloud (Terraform, region us-east4)
│   ├── awsdev/                LEGACY AWS (do not add new things here)
│   └── modules/gcp, modules/aws
├── .github/workflows/         CI (pr-checks.yml) and deploy (deploy-gcp.yml)
├── scripts/                   fix.sh, verify.sh, ops scripts
└── docs/                      You are here
```

---

## 4. "I need to change X — which files?" (the cheat sheet)

| I need to… | Backend files | Frontend files |
|---|---|---|
| Add a new API endpoint | `apps/api/app/features/<domain>/routes.py` + `schemas.py` + `service.py`; mount in `apps/api/main.py` if it is a new router | `frontend/src/features/<domain>/api.ts` |
| Add a new page | — | `frontend/src/app/(shell)/(workspace)/<route>/page.tsx` (logged-in) or `frontend/src/app/<route>/page.tsx` (public) |
| Add a DB column / table | `apps/api/app/models/<table>.py` + a new `apps/api/migrations/<name>.sql` (applied by hand) | Types in `frontend/src/features/<domain>/api.ts` or `frontend/src/types/` |
| Change who can call an endpoint | `apps/api/app/features/auth/context.py` (`require_admin()`, `require_owner()`, …) used via `Depends(...)` in the route | `frontend/src/lib/auth/useAuthRole.ts`, `frontend/src/hooks/usePermissions.ts` (UI only — server must enforce) |
| Change a prompt | `apps/api/app/prompts/**.j2` (find via `app/prompts/registry.py`) | — |
| Change which model / temperature | The client call next to the feature (e.g. `app/voice/core/openai_client.py`, `app/core/config.py` → `DEFAULT_CHAT_MODEL`) | — |
| Change the voice bot's behavior | `apps/api/app/voice/` (persona + prompt) and `apps/voice-agent/salesnest_agent/` (audio pipeline) | `frontend/src/features/voice/`, `frontend/src/store/voiceSessionStore.ts` |
| Change RAG / document autofill | `apps/api/app/features/onboarding_rag/` | `frontend/src/features/onboarding/rag/` |
| Change Hatch lesson generation | `apps/ai-orchestrator/hatch/` + `apps/api/app/prompts/hatch/` | `frontend/src/features/hatch-*` |
| Change a scheduled/background job | `apps/api/app/features/pulse/scheduler.py`, `features/feedback/background.py`, `BackgroundTasks` in routes | — |
| Change a CRM / Slack / Gmail integration | `apps/api/app/features/crm/`, `features/workspace/`, `app/workspace/connectors/`, `apps/mcp-data-services/` | `frontend/src/features/crm/`, `features/workspace/` |
| Add a new env var / secret | `apps/api/app/core/config.py` (add field) + `.env.example`; for prod see [04_DATABASE_AND_GCP.md §14](04_DATABASE_AND_GCP.md#14-adding-a-new-secret-step-by-step) | `frontend/.env.local` + Docker build args in `.github/workflows/pr-checks.yml` and `deploy-gcp.yml` |
| Change UI wording that depends on role | — | `frontend/src/lib/wording/` |
| Change sidebar navigation | — | `frontend/src/components/layout/Sidebar.tsx` |

**Golden search habit:** start from what you can see. Find a visible string on the page → `rg "that string" frontend/src` → find the component → find the `api.get('/api/...')` call → `rg "/the-path" apps/api/app` (or look up the prefix in `apps/api/main.py`) → read the route → read the service.

---

## 5. Life of one request (end to end)

Example: a rep opens the Pulse news card.

1. **Browser** renders a component that calls `industryPulse()` in `frontend/src/features/pulse/api.ts`.
2. That calls `api.get('/api/pulse/industry')` from `frontend/src/lib/api/authFetch.ts`, which:
   - gets the Supabase JWT from `useAuthStore` (`frontend/src/store/authStore.ts`)
   - adds `Authorization: Bearer <jwt>` and, for Owners, `X-SalesNest-Unit-Id`
   - sends it to `NEXT_PUBLIC_API_URL` (`http://localhost:8000` locally; the same domain in the cloud)
3. **Load balancer** (cloud only) sees `/api/*` and forwards to a backend VM.
4. **FastAPI** (`apps/api/main.py`) runs middleware: `RequestTracingMiddleware` gives it a correlation id (`X-Correlation-ID`), gzip, CORS.
5. Router mounted at `/api/pulse` → `apps/api/app/features/pulse/routes.py`.
6. The route depends on `get_auth_context` (`app/features/auth/context.py`):
   - decodes the JWT with `SUPABASE_JWT_SECRET` (`app/features/auth/routes.py::get_current_user`)
   - loads the `Profile` row → role + `organization_id`
   - stores the org id so DB sessions set `app.current_org_id` (row-level security)
7. Route calls `PulseService` (`service.py`) → `repository.py` runs SQL through a SQLAlchemy `Session` from `get_db()` (`app/core/database.py`) → **Supabase Postgres**.
8. Pydantic schema (`schemas.py`) shapes the JSON response.
9. Back in the browser, `authFetch` returns `{ data, error, status }`; React Query caches it; the component renders.

If any step fails, [05_DEBUGGING_PLAYBOOK.md](05_DEBUGGING_PLAYBOOK.md) walks you through which step and how to tell.

---

## 6. Your first week plan

1. **Day 1:** Follow [`../LOCAL_SETUP.md`](../LOCAL_SETUP.md). Get `make dev` running. Open http://localhost:8000/docs (Swagger lists every endpoint) and http://localhost:3000.
2. **Day 1:** Read [`../ENGINEERING.md`](../ENGINEERING.md) once fully.
3. **Day 2:** Trace one request end to end yourself (pick any page, follow §4's search habit). Put a `logger.info` in the route and see it print.
4. **Day 3:** Read [03_AI_RAG_VOICE.md](03_AI_RAG_VOICE.md) and run one practice call locally (needs the voice worker — see the voice doc).
5. **Day 4:** Read [04_DATABASE_AND_GCP.md](04_DATABASE_AND_GCP.md). Ask your lead for read access to the GCP project `salesnest-f1d64` and the Supabase dashboard.
6. **Day 5:** Pick a small ticket. Before pushing, run `make prepush` (auto-fixes formatting and runs the CI checks locally).

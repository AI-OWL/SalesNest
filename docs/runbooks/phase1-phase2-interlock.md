# Operational Manual: Connecting Phase 1 Ingestion to Phase 2 Intelligence

This document describes the architectural boundaries and integration mechanics between **Phase 1** (Data Ingestion Pipeline) and **Phase 2** (Cognitive LangGraph Processing Hub).

---

## 1. System Interlock Schema

Phase 1 and Phase 2 are **loosely coupled** through three interlocks only. Phase 2 never calls Gmail, Slack, or Microsoft APIs.

| Interlock | Mechanism | Owner |
|-----------|-----------|--------|
| **A — Canonical store** | Postgres table `workplace_events` (written by Phase 1, read by Phase 2 via API) | Backend monolith |
| **B — Job handoff** | SQS message on `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` after successful ingestion | Backend → ai-orchestrator |
| **C — Result writeback** | HTTP `POST /api/internal/workplace-intelligence/callback` | ai-orchestrator → Backend |

```mermaid
flowchart TB
  subgraph P1 [Phase 1 — Ingestion]
    UI[Integrations UI]
    API[FastAPI /api/workplace]
    IW[workplace.workers.ingestion_worker]
    IQ[(workplace_ingestion_jobs)]
    EV[(workplace_events)]
    UI --> API
    API --> IQ
    IQ --> IW
    IW --> EV
  end

  subgraph Handoff [Interlock B]
    SQS[[WORKPLACE_INTELLIGENCE_SQS]]
  end

  subgraph P2 [Phase 2 — Intelligence]
    AW[apps/ai-orchestrator worker]
    LG[LangGraph + Postgres checkpoints]
    IR[(workplace_intelligence_runs)]
    AW --> LG
  end

  subgraph InterlockA [Interlock A — context-pack]
    CP[GET /api/internal/workplace/context-pack]
  end

  subgraph InterlockC [Interlock C — callback]
    CB[POST /api/internal/workplace-intelligence/callback]
  end

  API -->|sync succeeded + events| SQS
  SQS --> AW
  AW --> CP
  CP --> EV
  AW --> LG
  AW --> CB
  CB --> IR
```

### 1.1 Database entities and keys

| Table | Phase | Purpose |
|-------|-------|---------|
| `workplace_connections` | 1 | OAuth credentials, allowlists, sync cursors |
| `workplace_ingestion_jobs` | 1 | Per-sync job (`queued` → `processing` → `succeeded` / `failed`) |
| `workplace_events` | 1 | Canonical normalized messages (unique per `connection_id` + `external_id`) |
| `workplace_oauth_states` | 1 | Durable OAuth `state` (patch migration) |
| `workplace_intelligence_runs` | 2 | Multi-agent run lifecycle and outputs |

**Foreign key chain (Phase 2 run → Phase 1 job):**

```text
workplace_intelligence_runs.ingestion_job_id  →  workplace_ingestion_jobs.id
workplace_ingestion_jobs.connection_id        →  workplace_connections.id
workplace_events.connection_id              →  workplace_connections.id
```

**LangGraph checkpoint thread ID:** `langgraph_thread_id` = `str(ingestion_job_id)` (same value passed as `configurable.thread_id` in the orchestrator).

### 1.2 Air-gap rule (non-negotiable)

| Allowed in Phase 2 | Forbidden in Phase 2 |
|--------------------|----------------------|
| Read `context-pack` (redacted `content` field) | LangChain Gmail/Slack loaders |
| Read `workplace_intelligence_runs` via callback | Live OAuth tokens from `workplace_connections` |
| LangGraph state in Postgres checkpointer | Direct provider HTTP calls |

---

## 2. Infrastructure Setup & Environment Matrix

The decoupled services interact via **HTTPS** (internal APIs), **Amazon SQS** (job handoff), and **Postgres** (canonical data + LangGraph checkpoints). Both runtimes must share the same secrets for system-to-system auth and the same intelligence queue URL.

> **Repo paths:** In this monorepo the core API lives under `backend/` (deployed as the SaaS API). Some deployments label this service `apps/core-backend` — use the same variable names in whichever `.env` file that process loads (e.g. `/opt/salesnest/backend.env` on EC2).

### 2.1 Core SaaS backend config

**File (local):** `backend/.env`  
**File (production):** server env / `backend.env` on the API host  
**Alias (your layout):** `apps/core-backend/.env`

```bash
# ── Inter-service auth (Phase 1 internal APIs + Phase 2 read/write) ─────────
# Must match SALESNEST_WORKPLACE_SERVICE_TOKEN on ai-orchestrator exactly.
WORKPLACE_INTERNAL_SERVICE_TOKEN="secure_system_to_system_secret_token_here"

# ── Phase 1: async ingestion worker ─────────────────────────────────────────
WORKPLACE_INGESTION_SQS_QUEUE_URL="https://sqs.us-east-2.amazonaws.com/ACCOUNT/salesnest-workplace-ingestion"
WORKPLACE_INGESTION_VISIBILITY_TIMEOUT_SECONDS=240

# ── Phase 2: handoff to ai-orchestrator (producer) ───────────────────────────
WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL="https://sqs.us-east-2.amazonaws.com/ACCOUNT/salesnest-workplace-intelligence"
WORKPLACE_INTELLIGENCE_VISIBILITY_TIMEOUT_SECONDS=600

# ── Shared with Phase 1 OAuth + DB ───────────────────────────────────────────
FRONTEND_URL="https://salesnest.org"
CREDENTIALS_ENCRYPTION_KEY="<fernet-key>"
DATABASE_URL="postgresql://..."
AWS_REGION="us-east-2"

# Phase 1 provider OAuth (see WORKPLACE_INGESTION_SETUP.md)
SLACK_CLIENT_ID=""
SLACK_CLIENT_SECRET=""
SLACK_REDIRECT_URI="https://api.salesnest.org/api/workplace/oauth/callback/slack"
GOOGLE_CLIENT_ID=""
GOOGLE_CLIENT_SECRET=""
GOOGLE_REDIRECT_URI="https://api.salesnest.org/api/workplace/oauth/callback/gmail"
MICROSOFT_CLIENT_ID=""
MICROSOFT_CLIENT_SECRET=""
MICROSOFT_TENANT_ID="common"
MICROSOFT_REDIRECT_URI="https://api.salesnest.org/api/workplace/oauth/callback/outlook"
```

### 2.2 AI orchestrator config (Phase 2 consumer)

**File:** `apps/ai-orchestrator/.env` (see also `.env.example`)

```bash
OPENAI_API_KEY="sk-proj-..."

# Docker / Compose (preferred):
CORE_BACKEND_URL="http://core-backend:8000"
# Production alias: SALESNEST_API_URL="https://api.salesnest.org"

SALESNEST_WORKPLACE_SERVICE_TOKEN="secure_system_to_system_secret_token_here"

AWS_REGION="us-east-1"
# Plain URL only — do not wrap in markdown [text](url)
WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL="https://sqs.us-east-1.amazonaws.com/123456789012/workplace-intelligence-queue"
WORKPLACE_INTELLIGENCE_VISIBILITY_TIMEOUT_SECONDS=600

INTELLIGENCE_DB_URI="postgresql://postgres:postgres@supabase-db:5432/postgres"
# Alias: DATABASE_URL
```

### 2.3 Environment matrix (cross-service)

| Variable | Backend (Phase 1 + internal API) | ai-orchestrator (Phase 2) | Must match? |
|----------|-----------------------------------|---------------------------|-------------|
| `WORKPLACE_INTERNAL_SERVICE_TOKEN` | ✓ Producer & validator | as `SALESNEST_WORKPLACE_SERVICE_TOKEN` | **Yes — identical string** |
| `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` | ✓ Enqueue after sync | ✓ Long-poll consumer | **Yes — same queue URL** |
| `WORKPLACE_INTELLIGENCE_VISIBILITY_TIMEOUT_SECONDS` | optional | ✓ Receive visibility | Recommended aligned |
| `AI_ORCHESTRATOR_URL` | ✓ HITL resume proxy | ✓ `POST /resume` listener | Backend must reach orchestrator HTTP |
| `WORKPLACE_INGESTION_SQS_QUEUE_URL` | ✓ Enqueue ingestion | — | Backend + ingestion worker only |
| `DATABASE_URL` | ✓ SQLAlchemy | ✓ LangGraph checkpoints | Same cluster; different tables |
| `AWS_REGION` | ✓ boto3 SQS | ✓ boto3 SQS | Yes |
| `CORE_BACKEND_URL` / `SALESNEST_API_URL` | — | ✓ HTTP client target | Docker: `http://core-backend:8000` |
| `INTELLIGENCE_DB_URI` / `DATABASE_URL` | optional | ✓ LangGraph checkpoints | Same Postgres as backend |
| `OPENAI_API_KEY` | — | ✓ Agent LLM calls | Orchestrator only |
| `FRONTEND_URL` | ✓ OAuth redirects | — | Backend only |
| Provider OAuth (`GOOGLE_*`, etc.) | ✓ Phase 1 only | **Must not be set** | Air-gap |

### 2.4 Network endpoints used between services

| Caller | Method | URL | Auth header |
|--------|--------|-----|-------------|
| ai-orchestrator → backend | `GET` | `{SALESNEST_API_URL}/api/internal/workplace/context-pack` | `Authorization: Bearer <token>` |
| ai-orchestrator → backend | `POST` | `{SALESNEST_API_URL}/api/internal/workplace-intelligence/callback` | `Authorization: Bearer <token>` |
| MCP / tooling (optional) | `GET` | Same internal workplace routes | `Bearer` or `X-Service-Token` |
| Backend → AWS | SQS `SendMessage` | Ingestion + intelligence queue URLs | IAM role / keys on host |
| ai-orchestrator → AWS | SQS `ReceiveMessage` | Intelligence queue only | IAM role / keys on host |

Internal routes **reject** unauthenticated traffic; they are not for browser or public clients.

### 2.5 Frontend (reference only)

**File:** `frontend/.env.local` / build-time env

```bash
NEXT_PUBLIC_API_URL="https://api.salesnest.org"
```

Workplace connect/sync uses **user JWT** on `/api/workplace/*` (admin). Phase 2 never uses the frontend env.

### 2.6 Pre-flight checklist (both environments)

- [ ] `WORKPLACE_INTERNAL_SERVICE_TOKEN` set on **both** backend and ai-orchestrator (identical value).
- [ ] `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` set on **both** (identical URL).
- [ ] Migrations applied: Phase 1 + Phase 1 patch + Phase 2 intelligence.
- [ ] Ingestion worker running if using `WORKPLACE_INGESTION_SQS_QUEUE_URL`.
- [ ] Intelligence worker running (`PYTHONPATH=src python -m worker`, Python 3.11+).
- [ ] `OPENAI_API_KEY` and `DATABASE_URL` on orchestrator host only.
- [ ] No Gmail/Slack/Microsoft secrets on orchestrator host (air-gap verification).

---

## 3. Phase 1 completion gate (when Phase 2 starts)

Phase 2 is triggered **only** when all of the following are true inside `WorkplaceEngine.run_sync_job`:

1. Ingestion job ends with `status = succeeded`.
2. `events_created > 0` **or** `events_updated > 0`.
3. `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` is set in backend config.

If the queue URL is unset, ingestion still succeeds but `workplace_ingestion_jobs.intelligence_job_enqueued = false`.

**Sequence inside backend (`engine.py`):**

1. Create row in `workplace_intelligence_runs` (`status = pending`, window copied from ingestion job).
2. `enqueue_intelligence_job(...)` → SQS body (see §4).
3. Set `workplace_ingestion_jobs.intelligence_job_enqueued = true`.
4. On SQS failure: intelligence run → `failed`, ingestion job still `succeeded` with `intelligence_job_enqueued = false`.

---

## 4. SQS message contracts

### 4.1 Phase 1 — Ingestion queue

**Env:** `WORKPLACE_INGESTION_SQS_QUEUE_URL`  
**Consumer:** `backend` → `python -m app.features.workplace.workers.ingestion_worker`

```json
{
  "job_id": "uuid",
  "organization_id": "uuid",
  "connection_id": "uuid",
  "mode": "manual|backfill|incremental",
  "days": 30,
  "window_start": "2026-05-26T12:00:00+00:00",
  "window_end": "2026-05-26T12:05:00+00:00"
}
```

### 4.2 Phase 2 — Intelligence queue (interlock B)

**Env:** `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` (backend + ai-orchestrator)  
**Producer:** `backend/app/features/workplace/intelligence_sqs.py`  
**Consumer:** `apps/ai-orchestrator` → `python -m worker`

**Compact message (manual / external triggers):**

```json
{
  "org_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "job_id": "c3b7b92a-1c3d-4e5f-8a1a-2b3c4d5e6f7a",
  "time_window": "last_24h"
}
```

**Verbose message (auto-enqueue after ingestion):**

```json
{
  "run_id": "uuid",
  "org_id": "uuid",
  "organization_id": "uuid",
  "job_id": "uuid",
  "ingestion_job_id": "uuid",
  "time_window_start": "ISO-8601",
  "time_window_end": "ISO-8601",
  "time_window": "last_24h"
}
```

| Field | Required | Notes |
|-------|----------|-------|
| `org_id` / `organization_id` | Yes | Tenant scope |
| `job_id` / `ingestion_job_id` | Yes | LangGraph `thread_id` |
| `run_id` | No | Defaults to `job_id` |
| `time_window` | No* | Relative token: `last_1h`, `last_24h`, `last_7d`, `last_30d`, `last_90d`, or `last_Nh` / `last_Nd` |
| `time_window_start` / `time_window_end` | No* | Explicit ISO bounds; overrides `time_window` when set |

\* Provide either `time_window` **or** explicit ISO bounds.

---

## 5. Internal HTTP contracts

**Authentication (both services):**  
`Authorization: Bearer <WORKPLACE_INTERNAL_SERVICE_TOKEN>`  
or `X-Service-Token: <same value>`

### 5.1 Interlock A — Read context (Phase 2 input)

```http
GET /api/internal/workplace/context-pack
  ?organization_id={uuid}
  &window_start={ISO-8601}
  &window_end={ISO-8601}
  &limit=200
```

Public admin mirror: `GET /api/workplace/context-pack` (same JSON shape).

**Response (`WorkplaceContextPackAgentResponse`):**

```json
{
  "org_id": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
  "metadata": {
    "window_start": "2026-05-25T00:00:00Z",
    "window_end": "2026-05-26T00:00:00Z",
    "event_count": 2,
    "content_policy": "redacted_only"
  },
  "events": [
    {
      "event_id": "uuid",
      "provider": "slack",
      "channel_name": "sales-deals",
      "author_id": "usr_slack_99",
      "body_redacted": "[REDACTED_NAME] offered a [REDACTED_NUMBER]% discount..."
    }
  ]
}
```

| Field | Policy |
|-------|--------|
| `metadata.content_policy` | Always `"redacted_only"` |
| `events[].body_redacted` | Only field used by agents for message text |
| `events[].event_id` | Internal `workplace_events.id` (UUID string) |

### 5.2 Interlock C — Write results (Phase 2 output)

```http
POST /api/internal/workplace-intelligence/callback
Content-Type: application/json
```

**Request body:**

```json
{
  "run_id": "uuid",
  "organization_id": "uuid",
  "ingestion_job_id": "uuid",
  "status": "pending|processing|completed|failed|awaiting_review|pending_review",
  "summary_signals": {},
  "coaching_patterns": {},
  "error_log": "optional string"
}
```

**Callback timeline (happy path):**

| Order | `status` | Set by |
|-------|----------|--------|
| 1 | `pending` | Backend on enqueue |
| 2 | `processing` | ai-orchestrator worker start |
| 3a | `pending_review` | Graph hit `interrupt()` at `admin_review_node` (dehydrated thread) |
| 3b | `completed` | Resumed with `admin_decision = approved` (or `modify` + drafts) |
| 3c | `failed` | Exception or discard path |

### 5.3 HITL resume (admin portal → orchestrator)

```http
PATCH /api/workplace/intelligence-runs/{thread_id}/resume
Authorization: Bearer <admin JWT>
Content-Type: application/json
```

**Request body:**

```json
{
  "admin_decision": "approved",
  "modified_curriculum_drafts": [
    {
      "module_title": "Discount Compliance Management",
      "target_skill_gap": "Closing structures within authorized limits",
      "outline_points": ["When to escalate a deal", "Standard legal boundaries"]
    }
  ]
}
```

Core backend forwards to ai-orchestrator:

```http
POST {AI_ORCHESTRATOR_URL}/resume
```

which invokes `Command(resume={...})` with `configurable.thread_id = thread_id` (= ingestion `job_id`).

**Payload mapping:**

| JSON field | Typical content |
|------------|-----------------|
| `summary_signals` | `merged_signals` from LangGraph (patterns, mistakes, problems, triage) |
| `coaching_patterns` | `{ "proposals": [...], "admin_decision": "..." }` |

---

## 6. State machines

### 6.1 `workplace_ingestion_jobs.status`

```text
queued → processing → succeeded | failed
```

### 6.2 `workplace_intelligence_runs.status`

```text
pending → processing → completed | failed | awaiting_review
                              ↑
                    (HITL interrupt — resume later)
```

### 6.3 LangGraph graph (Phase 2)

```text
load_context → triage ──skip──→ END
                │
                continue
                ↓
         pattern_miner → parallel_specialists → merge_signals
                → practice_linker → curriculum_drafter → quality_check
                → admin_review → interrupt (pending_review)
                → resume(Command) → persist | discard → END
```

---

## 7. Runtime topology

| Process | Package | Command | Requires |
|---------|---------|---------|----------|
| API | `backend` | `uvicorn main:app` | Postgres, OAuth env |
| Ingestion worker | `backend` | `PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker` | `WORKPLACE_INGESTION_SQS_QUEUE_URL` |
| Intelligence worker | `workplace-intelligence` | `workplace-intelligence-worker` | `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` |
| HITL resume API | `workplace-intelligence` | `workplace-intelligence-api` | `INTELLIGENCE_DB_URI`, `CORE_BACKEND_URL` |
| Intelligence worker | `apps/ai-orchestrator` | `PYTHONPATH=src python -m worker` | Python **3.11+**, `OPENAI_API_KEY`, `DATABASE_URL`, intelligence SQS |

**Shared secrets:**

| Variable | Backend | ai-orchestrator |
|----------|---------|-----------------|
| `WORKPLACE_INTERNAL_SERVICE_TOKEN` | ✓ | as `SALESNEST_WORKPLACE_SERVICE_TOKEN` |
| `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL` | ✓ (producer) | ✓ (consumer) |
| `DATABASE_URL` | ✓ | ✓ (LangGraph `AsyncPostgresSaver`) |

---

## 8. Human-in-the-loop (admin resume)

When the graph calls `interrupt()` at `admin_review_node`:

1. Worker posts callback with `status = awaiting_review`.
2. SQS message is **deleted** (run is durable in Postgres + LangGraph checkpoints).
3. Admin approves in product UI (future) or ops resumes manually:

```python
from langgraph.types import Command
await app.ainvoke(
    Command(resume={"decision": "approve"}),
    config={"configurable": {"thread_id": "<ingestion_job_id>"}},
)
```

4. Post another callback: `status = completed` with final `coaching_patterns`.

---

## 9. Failure modes and operations

| Symptom | Likely cause | Action |
|---------|--------------|--------|
| `intelligence_job_enqueued = false` | No intelligence SQS URL or zero events synced | Set queue URL; verify allowlist + sync |
| Intelligence run `failed` + `SQS enqueue failed` | IAM / wrong queue URL | Fix AWS creds and env |
| Worker 401 on context-pack | Token mismatch | Align `WORKPLACE_INTERNAL_SERVICE_TOKEN` |
| `pending_review` stuck | No resume after interrupt | `PATCH /api/workplace/intelligence-runs/{thread_id}/resume` or `POST /resume` on orchestrator |
| Empty context-pack | Window filter too narrow or no events | Widen `days` on sync; check `workplace_events` |
| Duplicate intelligence runs | Multiple syncs with events | Expected: one run per successful ingestion job |

---

## 10. Verification checklist

1. **Phase 1:** Connect provider → allowlist → sync → rows in `workplace_events`.
2. **Handoff:** Row in `workplace_intelligence_runs` + message on intelligence SQS.
3. **Phase 2:** Run `status` → `processing` → `awaiting_review` or `completed`.
4. **Outputs:** `summary_signals` and `coaching_patterns` populated on run row.
5. **Air-gap:** Confirm ai-orchestrator logs show only `context-pack` HTTP calls (no google/slack/microsoft hosts).

---

## 11. Related documents

- [WORKPLACE_INGESTION_SETUP.md](../../backend/docs/WORKPLACE_INGESTION_SETUP.md) — Phase 1 env and workers
- [workplace-data-layer.md](../architecture/workplace-data-layer.md) — Architecture overview
- [apps/ai-orchestrator/README.md](../../apps/ai-orchestrator/README.md) — Phase 2 worker and HITL

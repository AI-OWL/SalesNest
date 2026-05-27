# Workplace Intelligence — End-to-End Pipeline

Non-technical overview: [product brief in team docs]. This file is the **developer map**.

## Architecture

```text
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase 1 — Ingestion (workplace-data + backend)                          │
│  OAuth → allowlist → sync → redact → workplace_events → ingestion SQS   │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ intelligence SQS
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Phase 2 — Multi-agent (workplace-intelligence)                          │
│  context-pack + org-context → LangGraph → HITL → callback               │
└───────────────────────────────┬─────────────────────────────────────────┘
                                │ approve
                                ▼
┌─────────────────────────────────────────────────────────────────────────┐
│ Publish (backend)                                                       │
│  Company DNA insights + draft Hatch modules                             │
└─────────────────────────────────────────────────────────────────────────┘

        MCP (optional) ──HTTP──► internal workplace APIs (read-only)
```

## Packages

| Package | Phase | Responsibility |
|---------|-------|----------------|
| `workplace-data/` | 1 | Connectors, redaction, context-pack builder |
| `backend/.../workplace/` | 1+2 shell | API, DB, SQS enqueue, publish, resume proxy |
| `workplace-intelligence/` | 2 | LangGraph agents, SQS worker, HITL API |
| `mcp-server/` | tooling | MCP tools → internal HTTP |
| `shared-contracts/` | all | JSON shapes (docs + optional pip package) |

## LangGraph specialists

| Step | Node | Output |
|------|------|--------|
| 1 | Triage | skip or continue |
| 2 | Pattern miner | themes + quotes |
| 3 | Mistake extractor | playbook deviations |
| 4 | Problem spotter | blockers / escalations |
| 5 | Practice linker | themes ↔ low Hatch scores |
| 6 | Curriculum drafter | module proposals (draft) |
| 7 | Quality check | filter weak proposals |
| 8 | Admin review | **interrupt** — human approves |
| 9 | Persist | callback → DNA + Hatch drafts |

Code: `workplace-intelligence/workplace_intel/agents/`

## Local development

### 1. Install

```bash
pip install -e workplace-data
pip install -e workplace-intelligence
pip install -e mcp-server
cd backend && pip install -r requirements.txt
```

### 2. Database migrations

Apply in order (Supabase SQL editor):

1. `backend/migrations/workplace_ingestion_phase1.sql`
2. `backend/migrations/workplace_ingestion_phase1_patch.sql`
3. `backend/migrations/workplace_intelligence_phase2.sql`
4. `backend/migrations/workplace_intelligence_phase2_patch.sql`

### 3. Environment (minimum)

**backend/.env**

```env
WORKPLACE_INTERNAL_SERVICE_TOKEN=dev-shared-secret
WORKPLACE_INGESTION_SQS_QUEUE_URL=...        # optional for async sync
WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL=...
AI_ORCHESTRATOR_URL=http://127.0.0.1:8080
OPENAI_API_KEY=sk-...                        # only if testing publish LLM paths
```

**workplace-intelligence/.env**

```env
OPENAI_API_KEY=sk-...
CORE_BACKEND_URL=http://127.0.0.1:8000
SALESNEST_WORKPLACE_SERVICE_TOKEN=dev-shared-secret
INTELLIGENCE_DB_URI=postgresql://...
WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL=...
AWS_REGION=us-east-1
```

**mcp-server/.env**

```env
SALESNEST_API_URL=http://127.0.0.1:8000
SALESNEST_WORKPLACE_SERVICE_TOKEN=dev-shared-secret
```

### 4. Run processes

```bash
# Terminal 1 — API
make workplace-api

# Terminal 2 — ingestion worker (if using SQS)
make workplace-ingestion-worker

# Terminal 3 — intelligence worker
make workplace-intelligence-worker

# Terminal 4 — HITL resume API
make workplace-intelligence-api

# Terminal 5 — MCP (optional)
make workplace-mcp
```

### 5. Test graph without SQS

```bash
make workplace-graph-local ORG_ID=<uuid> JOB_ID=<uuid>
```

Requires backend running and events in `workplace_events` for that org/window.

## Admin flow

1. Settings → Integrations → connect Slack/Gmail.
2. Pick allowlisted channels → Sync.
3. Intelligence run → `pending_review` in Company DNA panel.
4. Approve → DNA insights + draft Hatch modules.

## Related

- [phase1-phase2-interlock.md](runbooks/phase1-phase2-interlock.md)
- [WORKPLACE_INGESTION_SETUP.md](../backend/docs/WORKPLACE_INGESTION_SETUP.md)
- [MONOREPO_LAYOUT.md](MONOREPO_LAYOUT.md)

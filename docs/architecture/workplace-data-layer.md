# Workplace data layer (Phase 1)

## Purpose

Canonical store for workplace signals (Slack, Gmail, Google Workspace mail, Outlook, Teams) used by Company DNA and future multi-agent / MCP consumers.

## Components

| Layer | Location | Role |
|-------|----------|------|
| Ingestion API | `backend/app/features/workplace/` | OAuth, allowlists, sync jobs |
| Storage | `workplace_connections`, `workplace_events`, `workplace_ingestion_jobs` | Postgres (Supabase) |
| Async worker | `python -m app.features.workplace.workers.ingestion_worker` | SQS consumer |
| Domain package | `workplace-data/workplace_data/` | `connectors/`, `core/`, `redaction.py` |
| Intelligence | `workplace-intelligence/workplace_intel/` | `agents/`, `prompts/`, worker, HITL API |
| Contracts | `shared-contracts/` | `salesnest_contracts.workplace` |
| MCP | `mcp-server/mcp_server/tools/` | Thin HTTP tools |
| Admin API | `/api/workplace/*` | Connect, configure, sync (JWT + admin) |
| Internal read API | `/api/internal/workplace/*` | MCP / automation (`X-Service-Token`) |
| MCP adapter | `mcp-server/` | Tools over internal API (no direct DB) |

## Data flow

1. Admin connects provider → OAuth → encrypted credentials in `workplace_connections`.
2. Admin sets allowlist (channels, labels, folders, `teamId:channelId`).
3. `POST /connections/{id}/sync` creates `workplace_ingestion_jobs` → SQS (prod) or background task (dev).
4. Worker runs provider sync → upsert `workplace_events` (idempotent on `connection_id` + `external_id`).
5. Agents read via `GET /context-pack` or MCP `workplace_get_context_pack` (`org_id`, `metadata`, `events[].body_redacted` only).

## End-to-end pipeline (Phase 1 + Phase 2)

```text
Admin Connect/Refresh (Settings → Integrations or Company DNA)
  → OAuth → post_connect bootstrap (default INBOX for mail)
  → ingestion sync → workplace_events (redacted)
  → SQS intelligence → ai-orchestrator LangGraph
       Triage → Pattern miner → Mistake extractor → Problem spotter
       → Curriculum drafter → HITL pending_review
  → Admin Approve (Company DNA panel)
  → company_dna.ai_insights.workplace_intelligence
  → Hatch draft modules + automated content generation
```

MCP tools (`mcp-server/`) call the same internal APIs — never Gmail/Slack/Graph directly.

## Security

- **Never** return raw `body_text` from context-pack; agents consume `body_redacted` only.
- Internal routes require `WORKPLACE_INTERNAL_SERVICE_TOKEN`.
- OAuth `state` persisted in `workplace_oauth_states` (TTL, multi-replica safe).

## Migrations

1. `backend/migrations/workplace_ingestion_phase1.sql`
2. `backend/migrations/workplace_ingestion_phase1_patch.sql` (unique org+provider, oauth states)

## Phase 2 (implemented)

- `apps/ai-orchestrator/` — LangGraph multi-agent worker
- Table `workplace_intelligence_runs`
- SQS `WORKPLACE_INTELLIGENCE_SQS_QUEUE_URL`
- Internal callback `POST /api/internal/workplace-intelligence/callback`
- Auto-enqueue after successful ingestion when SQS is configured

## Not yet

- Vector RAG / embeddings
- Domain-wide Google Workspace delegation
- Company DNA UI wiring for intelligence outputs

# SalesNest

AI-powered sales training platform — monorepo structured for future **polyrepo** split.

## Start here

| Read first | Purpose |
|------------|---------|
| [docs/MONOREPO_LAYOUT.md](docs/MONOREPO_LAYOUT.md) | How packages connect and map to future repos |
| [docs/runbooks/phase1-phase2-interlock.md](docs/runbooks/phase1-phase2-interlock.md) | Workplace ingestion → intelligence pipeline |
| [backend/docs/WORKPLACE_INGESTION_SETUP.md](backend/docs/WORKPLACE_INGESTION_SETUP.md) | Ops setup |

## Repository map

```
SalesNest/
├── frontend/                  → salesnest-frontend (Next.js UI)
├── backend/                   → salesnest-backend (FastAPI, Postgres, auth)
├── workplace-data/            → salesnest-workplace-data (Phase 1 ingestion)
├── workplace-intelligence/    → salesnest-workplace-intelligence (Phase 2 LangGraph)
├── mcp-server/                → salesnest-mcp-server (MCP tools)
├── shared-contracts/          → salesnest-shared-contracts (JSON shapes)
├── docs/                      → architecture & runbooks
└── infrastructure/            → Terraform / AWS
```

## Workplace platform flow

```text
1. Admin connects Slack/Gmail/…     → frontend + backend OAuth
2. Ingestion sync                 → workplace-data connectors + backend persistence
3. SQS → intelligence worker      → workplace-intelligence LangGraph
4. Admin approves coaching drafts → frontend Company DNA + backend HITL
5. MCP agents (optional)          → mcp-server → backend internal APIs
```

## Local install (workplace stack)

```bash
pip install -e workplace-data
pip install -e workplace-intelligence
pip install -e mcp-server
cd backend && pip install -r requirements.txt
```

## Deprecated

- `apps/ai-orchestrator/` — use `workplace-intelligence/` instead

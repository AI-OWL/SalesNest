# SalesNest API application package

Feature-driven FastAPI application aligned with the monorepo layout.

## Layout

```text
app/
├── core/                 # Global infrastructure (config, database, security)
├── models/               # SQLAlchemy table definitions
│   ├── user.py           # Users, orgs, profiles
│   ├── token.py          # OAuth token storage
│   ├── alert.py          # Audit logs and flags
│   └── course.py         # Hatch LMS tables
├── services/             # Decoupled business logic
│   ├── token_service.py
│   ├── notification_service.py
│   └── lms_service.py
├── features/             # API routers by domain
│   ├── auth/             # Identity + oauth_gdrive / oauth_slack
│   ├── webhooks/         # Slack + GDrive inbound events
│   ├── admin_dashboard/  # Admin alerts + course graph actions
│   └── …                 # hatch_*, company_dna, workspace, etc.
├── prompts/              # Voice + API Jinja templates
├── workspace/            # Contracts, connectors, ingestion (no packages/ folder)
├── middleware/           # FastAPI request/response filters
├── utils/                # Text sanitization, logging helpers
├── voice/                # Real-time voice agent (WebSocket)
```

LangGraph orchestration lives in sibling **`apps/ai-orchestrator/`** (`graph`, `nodes`, `hatch`, `prompts`, `mcp_data_services`).

Sibling deployables live under `apps/` (`training-hub`, `ingestion-worker`, `mcp-data-services`, `ai-orchestrator`, `hubspot`).

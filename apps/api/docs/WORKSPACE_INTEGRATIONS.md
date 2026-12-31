# Workspace integrations (Flow B)

End-to-end path for **workspace tools and CRM apps** (Gmail, Slack, HubSpot, Salesforce, Follow Up Boss, etc.).

## Architecture

```text
Integrations UI → /api/workspace (OAuth 2.1 + PKCE)
       ↓
workspace_oauth_states (CSRF + code_verifier, 10 min TTL)
       ↓
workspace_connections (encrypted tokens — token vault)
       ↓
LangGraph auth graph (fetch_tokens → validate → prepare_mcp_context)
       ↓
app/workspace/connectors/*  (per-app pull → structure payload)
       ↓
ingestion layer (mask PII → workspace_ingest_events with structured payload)
       ↓
LangGraph ingest graph (parallel multi-agent analysis)
  load_queue → enrich_context + analyze_content → merge → is_issue?
       ↓ YES                          ↓ NO
  HITL pause (admin notification)     End
       ↓
ingestion-worker/run_worker.py  (heartbeat, hybrid webhook+pull)
       ↓
apps/mcp-data-services  (one MCP server per app, org-scoped tools)
```

## Supported providers

| Provider | Connector | MCP server | OAuth env |
|----------|-----------|------------|-----------|
| `google_drive` | `google/drive.py` | `mcp-google-drive` | `GOOGLE_CLIENT_*` |
| `google_gmail` | `google/gmail.py` | `mcp-google-gmail` | `GOOGLE_CLIENT_*` |
| `google_calendar` | `google/calendar.py` | `mcp-google-calendar` | `GOOGLE_CLIENT_*` |
| `google_chat` | `google/chat.py` | `mcp-google-chat` | `GOOGLE_CLIENT_*` |
| `slack` | `slack/connector.py` | `mcp-slack` | `SLACK_CLIENT_*` |
| `outlook` | `microsoft/outlook.py` | `mcp-outlook` | `MICROSOFT_CLIENT_*` |
| `microsoft_teams` | `microsoft/teams.py` | `mcp-microsoft-teams` | `MICROSOFT_CLIENT_*` |
| `hubspot` | `crm/hubspot.py` | `mcp-hubspot` | `HUBSPOT_CLIENT_*` |
| `salesforce` | `crm/salesforce.py` | `mcp-salesforce` | `SALESFORCE_CLIENT_*` |
| `followupboss` | `crm/followupboss.py` | `mcp-followupboss` | API key via `/connect` |

## OAuth 2.1

- **Google apps**: PKCE (S256) via shared `google/oauth.py`
- **Microsoft apps**: PKCE via `microsoft/oauth.py` (Graph API)
- **Slack**: OAuth v2 via `slack/oauth.py`
- **Token vault** refreshes access tokens 5 minutes before expiry (configurable)

## Database

Apply migrations in order:

```bash
psql "$DIRECT_URL" -f apps/api/migrations/workspace_integrations.sql
psql "$DIRECT_URL" -f apps/api/migrations/workspace_oauth_states.sql
```

## Environment variables

```bash
# Google (Drive, Gmail, Calendar, Chat)
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...

# Slack
SLACK_CLIENT_ID=...
SLACK_CLIENT_SECRET=...

# Notion (optional; redirect ${FRONTEND_URL}/settings/integrations/callback/notion)
# Without these, admins connect Notion with an internal integration secret.
NOTION_CLIENT_ID=...
NOTION_CLIENT_SECRET=...

# Microsoft (Outlook, Teams)
MICROSOFT_CLIENT_ID=...
MICROSOFT_CLIENT_SECRET=...
MICROSOFT_TENANT_ID=common

# CRM (HubSpot, Salesforce)
HUBSPOT_CLIENT_ID=...
HUBSPOT_CLIENT_SECRET=...
SALESFORCE_CLIENT_ID=...
SALESFORCE_CLIENT_SECRET=...

# Optional tuning
WORKSPACE_OAUTH_STATE_TTL_SECONDS=600
WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS=300
```

Redirect URIs (one per provider):

`{FRONTEND_URL}/settings/integrations/callback/{provider}`

Examples: `google_gmail`, `slack`, `outlook`, `microsoft_teams`

## LangGraph ingest pipeline

After each sync, `WorkspaceIngestOrchestrator` runs `graph_ingest.py`:

1. **load_queue** — load structured payloads from `workspace_ingest_events`
2. **enrich_context** — 7-day channel history, Company Information objections, CRM snippets, org memory
3. **detect_coaching** — rules + LLM classify sales struggle patterns
4. **analyze_content** — compliance / PII scan (parallel)
5. **cluster_patterns** — group signals by theme, score attention, update org memory
6. **merge_results** — combine coaching + compliance
7. **create_alerts** — persist `workspace_coaching_alerts` for admin HITL

## Coaching alerts API

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/workspace/coaching-alerts` | List pending alerts (admin/manager) |
| POST | `/api/workspace/coaching-alerts/{id}/approve` | Admin approves alert |
| POST | `/api/workspace/coaching-alerts/{id}/dismiss` | Admin dismisses |
| POST | `/api/workspace/coaching-alerts/{id}/generate-course` | Generate Hatch course from alert |

Apply migration: `apps/api/migrations/workspace_coaching_alerts.sql`

## Memory retention

- **Long-term org context** — `agent_memory_entries` key `coaching_context_{org_id}` (30-day rolling patterns)
- **Identity cache** — `workspace_identity_links` maps Slack/Teams/GChat users → profiles by email

## Run MCP servers

```bash
export MCP_ORGANIZATION_ID=<org-uuid>
cd apps/mcp-data-services

python -m salesnest_mcp --server google_gmail
python -m salesnest_mcp --server google_calendar
python -m salesnest_mcp --server google_chat
python -m salesnest_mcp --server slack
python -m salesnest_mcp --server outlook
python -m salesnest_mcp --server microsoft_teams
python -m salesnest_mcp --server hubspot
python -m salesnest_mcp --server salesforce
python -m salesnest_mcp --server followupboss
```

## CRM bridge

Existing `/api/crm` connections automatically mirror into `workspace_connections` on connect.
This runs the same auth graph, structured ingestion, LangGraph analysis, and MCP tooling.

## Frontend

- Settings: `/settings/integrations` → **Workspace tools** section
- OAuth callback: `/settings/integrations/callback/[provider]`

## Setup & testing

See **[COACHING_PIPELINE_SETUP_AND_TESTING.md](./COACHING_PIPELINE_SETUP_AND_TESTING.md)** for:

- Step-by-step `.env` / `.env.local` API key setup
- Database migration commands
- OAuth app registration (Slack, Google Chat, Teams)
- End-to-end coaching pipeline test checklist

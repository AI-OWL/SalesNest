# Workspace integrations (Flow B)

End-to-end path for **Google Drive** (Slack/Gmail follow the same layout).

## Architecture

```text
Company DNA UI → /api/workspace (OAuth, settings)
       ↓
workspace_connections (encrypted tokens)
       ↓
app/workspace/connectors/google/drive.py  (pull + search)
       ↓
ingestion-worker/run_worker.py  (heartbeat, async)
       ↓
workspace_ingest_events + workspace_document_chunks
       ↓
apps/mcp-data-services  (JSON-RPC tools for LLMs)
       ↓
apps/ai-orchestrator  (LangGraph workspace_watch)
```

## Database

Apply migration:

```bash
psql "$DIRECT_URL" -f apps/api/migrations/workspace_integrations.sql
```

## Configure Google OAuth

1. Google Cloud Console → OAuth client (Web).
2. Redirect URI: `{FRONTEND_URL}/settings/integrations/callback/google_drive`
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env`.

## API routes (`/api/workspace`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/providers` | List workspace providers |
| GET | `/connections` | Org connections |
| GET | `/connections/{provider}/oauth/url` | Start OAuth |
| POST | `/connections/{provider}/oauth/callback` | Finish OAuth |
| PATCH | `/connections/{provider}` | `watch_enabled`, `sync_mode` |
| POST | `/connections/{provider}/sync` | Manual pull (async) |
| POST | `/webhooks/{provider}` | Push notifications |
| GET | `/mcp-tools` | Per-org tool registry |

## Run services

```bash
# API
cd apps/api && source venv/bin/activate && pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Heartbeat worker
python ../ingestion-worker/run_worker.py

# MCP server (dev — pass a valid access token)
export MCP_GOOGLE_ACCESS_TOKEN=...
cd apps/mcp-data-services && python -m salesnest_mcp --server google_drive
```

## Prompts

All new workspace prompts live under `app/prompts/workspace/`. Register keys in `app/prompts/registry.py`.

## Frontend

- Company DNA: `/companydna` → **Workspace tools** section
- OAuth callback: `/settings/integrations/callback/google_drive`

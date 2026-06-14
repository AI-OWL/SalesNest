# Workspace integrations (Flow B)

End-to-end path for **Google Drive** (Slack/Gmail follow the same layout).

## Architecture

```text
Company DNA UI → /api/workspace (OAuth 2.1 + PKCE)
       ↓
workspace_oauth_states (CSRF + code_verifier, 10 min TTL)
       ↓
workspace_connections (encrypted tokens — token vault)
       ↓
LangGraph auth graph (fetch_tokens → validate → prepare_mcp_context)
       ↓
app/workspace/connectors/google/drive.py  (pull + search)
       ↓
ingestion layer (mask PII → workspace_ingest_events)
       ↓
ingestion-worker/run_worker.py  (heartbeat, hybrid webhook+pull)
       ↓
apps/mcp-data-services  (org-scoped JSON-RPC tools for LLMs)
       ↓
apps/ai-orchestrator  (LangGraph workspace_watch multi-agent)
```

## OAuth 2.1 (Google)

- **PKCE (S256)** on authorization and token exchange
- **Persistent OAuth state** in `workspace_oauth_states` (multi-instance safe)
- **Token vault** refreshes access tokens 5 minutes before expiry (configurable)
- Users stay connected via refresh tokens — no re-auth on every sync

## Database

Apply migrations in order:

```bash
psql "$DIRECT_URL" -f apps/api/migrations/workspace_integrations.sql
psql "$DIRECT_URL" -f apps/api/migrations/workspace_oauth_states.sql
```

Or use helper scripts:

```bash
cd apps/api
PYTHONPATH=. python scripts/apply_workspace_integrations_migration.py --apply
PYTHONPATH=. python scripts/apply_workspace_oauth_states_migration.py --apply
```

## Configure Google OAuth

1. Google Cloud Console → OAuth client (Web).
2. Redirect URI: `{FRONTEND_URL}/settings/integrations/callback/google_drive`
3. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in `apps/api/.env`.
4. Optional tuning:
   - `WORKSPACE_OAUTH_STATE_TTL_SECONDS=600` (default 10 min)
   - `WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS=300` (default 5 min)

## API routes (`/api/workspace`)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/providers` | List workspace providers |
| GET | `/connections` | Org connections |
| GET | `/connections/{provider}/oauth/url` | Start OAuth 2.1 + PKCE |
| POST | `/connections/{provider}/oauth/callback` | Finish OAuth, run auth graph, initial sync |
| PATCH | `/connections/{provider}` | `watch_enabled`, `sync_mode` |
| POST | `/connections/{provider}/sync` | Manual pull (async) |
| POST | `/webhooks/{provider}` | Push notifications (hybrid mode) |
| GET | `/mcp-tools` | Per-org tool registry |

## Post-connect flow

1. User completes Google OAuth → tokens encrypted in `workspace_connections`
2. LangGraph auth graph validates tokens and prepares MCP context
3. Initial pull sync ingests masked events into `workspace_ingest_events`
4. Heartbeat worker keeps tokens fresh and polls on schedule

## Run services

```bash
# API
cd apps/api && source venv/bin/activate && pip install -r requirements.txt
uvicorn main:app --reload --port 8000

# Heartbeat worker
python ../ingestion-worker/run_worker.py

# MCP server (production — org-scoped token from vault)
export MCP_ORGANIZATION_ID=<org-uuid>
export GOOGLE_CLIENT_ID=...
export GOOGLE_CLIENT_SECRET=...
cd apps/mcp-data-services && python -m salesnest_mcp --server google_drive

# MCP server (dev fallback)
export MCP_GOOGLE_ACCESS_TOKEN=...
```

## Frontend

- Settings: `/settings/integrations` → **Workspace tools** section
- OAuth callback: `/settings/integrations/callback/google_drive`

# packages/connectors/

**External system adapters** — how we talk to Slack, Gmail, Google Drive, Notion, and CRMs.

## In simple words

Each connector:

1. Uses OAuth tokens (provided by the host — API or MCP)  
2. **Lists** resources (channels, folders)  
3. **Fetches** new activity since a cursor  
4. Returns **normalized events** (same shape for every provider)  

Connectors are **dumb**: no “should we train Ravi?” logic.

## Subfolders (one per integration)

| Folder | Integrates with |
|--------|------------------|
| [`slack/`](slack/README.md) | Slack workspaces |
| [`google_gmail/`](google_gmail/README.md) | Gmail |
| [`google_drive/`](google_drive/README.md) | Google Drive |
| [`notion/`](notion/README.md) | Notion |
| [`crm/`](crm/README.md) | HubSpot, Salesforce (wraps existing `backend` CRM code) |
| [`stub/`](stub/README.md) | Fake data for local testing |

## Used by

- [`apps/ingestion-worker`](../../apps/ingestion-worker/README.md) — production sync  
- [`apps/mcp-data-services`](../../apps/mcp-data-services/README.md) — MCP tools  

## Status

**Scaffold only.**

# packages/ingestion-core/

**Ingestion business logic** — between connectors and the database.

## In simple words

| Responsibility | Example |
|----------------|---------|
| Start/finish sync | Insert `workspace_sync_runs`, update status |
| Idempotent writes | Same Slack message twice → one DB row |
| Cursors | Save `sync_cursor` / `webhook_cursor` on `crm_connections` |
| Map actor → rep | Match email to `profiles.id` when possible |

## Used by

- [`apps/ingestion-worker`](../../apps/ingestion-worker/README.md) only (not MCP, not LangGraph)

## Depends on

- [`contracts`](../contracts/README.md) — event types  
- [`connectors`](../connectors/README.md) — raw fetches  
- SQLAlchemy / DB access (via API’s DB layer until shared `packages/db` exists)

## Status

**Scaffold only.**

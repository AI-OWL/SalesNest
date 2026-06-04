# packages/contracts/

**Shared data contracts** — the “shape” of messages between services.

## In simple words

When the ingestion worker writes an event and the orchestrator reads it, both sides use the **same field names and types** defined here.

Examples (planned):

- `IngestEventV1` — one Slack message or email sent  
- `SyncRunV1` — start/finish of a pull job  
- `PatternDetectedV1` — “rep struggling with email follow-up”  
- `AdminAlertV1` — notification for admin dashboard  

## Technology

- Python: **Pydantic** models  
- Frontend: copied or generated into [`ts-types`](../ts-types/README.md)  

## Why separate from `connectors`?

Connectors know **Slack’s** JSON. Contracts know **our** database and queues.  
That separation lets you change Slack without breaking the orchestrator.

## Status

**Scaffold only** — add models when Flow B ingest starts.

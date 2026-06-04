# apps/ingestion-worker/

**Background data sync** — moves data from external workspaces into our database.

## In simple words

After an admin connects Slack or Gmail:

1. This worker **pulls** new messages/files on a schedule, **or**
2. Processes **webhooks** when something happens in real time  
3. Saves normalized rows to `workspace_sync_runs` and `workspace_ingest_events`  

It does **not** decide “Ravi needs training” — that is the AI orchestrator.

## Why a separate app?

- Sync can be slow and bursty  
- Scale workers without scaling the API  
- Clear security boundary (OAuth usage, rate limits)  

## Planned layout

```text
apps/ingestion-worker/
  src/salesnest_ingestion/
    main.py              # cron / queue consumer entry
    jobs/
      pull_connection.py # uses packages/connectors + ingestion-core
      process_webhook.py
```

## Depends on

- [`packages/connectors`](../../packages/connectors/README.md) — talk to Slack, Gmail, Drive, Notion  
- [`packages/ingestion-core`](../../packages/ingestion-core/README.md) — cursors, idempotent DB writes  
- [`packages/contracts`](../../packages/contracts/README.md) — event payload shapes  

## Triggers (later)

- Cron: every N minutes for `watch_enabled` connections  
- Queue message from API webhook handler  
- Manual “backfill” from admin UI  

## Status

**Scaffold only** — implement when Flow B ingest milestone starts.

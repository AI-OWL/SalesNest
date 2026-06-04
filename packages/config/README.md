# packages/config/

**Shared configuration** — environment variables used by all Python apps.

## In simple words

One place for:

- `DATABASE_URL`  
- OAuth client IDs (Slack, Google)  
- Feature flags (`FLOW_B_WORKER_ENABLED`)  
- Encryption key names (actual secrets stay in env/Secrets Manager)  

Each app (`api`, `ingestion-worker`, etc.) can add its own settings class that **extends** the shared base.

## Status

**Scaffold only.**

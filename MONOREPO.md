# SalesNest monorepo guide

Simple map of the repository. Each folder has its own `README.md` with more detail.

## The big picture

```text
                    ┌─────────────┐
                    │  frontend/  │  Users (reps, admins)
                    └──────┬──────┘
                           │ HTTPS
                    ┌──────▼──────┐
                    │  apps/api   │  Auth, REST, webhooks
                    └──────┬──────┘
           ┌───────────────┼───────────────┐
           ▼               ▼               ▼
   ┌───────────────┐ ┌─────────────┐ ┌──────────────────┐
   │ ingestion-    │ │ mcp-data-   │ │ ai-orchestrator  │
   │ worker        │ │ services    │ │ (LangGraph)      │
   └───────┬───────┘ └──────┬──────┘ └────────┬─────────┘
           │                │                  │
           └────────────────┼──────────────────┘
                            ▼
                    ┌───────────────┐
                    │   packages/   │  connectors, contracts, …
                    └───────┬───────┘
                            ▼
                    ┌───────────────┐
                    │   Postgres    │  Supabase
                    └───────────────┘
```

## Folders at a glance

| Path | One sentence |
|------|----------------|
| [`apps/`](apps/README.md) | Programs we deploy (API, workers, MCP servers, AI graphs). |
| [`packages/`](packages/README.md) | Shared Python/TS libraries imported by apps. |
| [`apps/api/`](apps/api/README.md) | **FastAPI** — main product API. |
| [`backend/`](backend/README.md) | Redirect stub (legacy path). |
| [`frontend/`](frontend/README.md) | Next.js UI for reps and admins. |
| [`infrastructure/`](infrastructure/README.md) | Cloud provisioning (Terraform, AWS). |

## Dependency rules

1. **`packages/*` must not import `apps/*`**
2. **`apps/*` may import `packages/*`**
3. **Apps should not import other apps** (use queues/APIs when split)
4. **`frontend` uses `@salesnest/ts-types`** from `packages/ts-types` (local `file:` dependency)

# SalesNest — Backend Apps

All backend services live here. **Start with the API** — everything else is optional for local dev.

## Quick start (API)

```bash
cd apps/api
cp .env.example .env    # edit secrets
make install
make dev
```

→ http://localhost:8000 · docs at `/docs`

## Folders

| Folder | Purpose |
|--------|---------|
| [`api/`](api/README.md) | **Main FastAPI app** — start here |
| [`training-hub/`](training-hub/README.md) | Training scenarios (loaded by API) |
| [`ingestion-worker/`](ingestion-worker/README.md) | Background workspace sync |
| [`mcp-data-services/`](mcp-data-services/README.md) | MCP tool servers |
| [`ai-orchestrator/`](ai-orchestrator/README.md) | LangGraph workflows |
| [`hubspot/`](hubspot/README.md) | HubSpot dev project |

## Postman

Import **`apps/api/postman/SalesNest.postman_collection.json`** into Postman to test all API routes with sample payloads.

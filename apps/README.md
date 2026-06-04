# apps/

**Deployable applications** — each subfolder is one program you run in Docker/ECS (or locally).  
Think: “one folder ≈ one future microservice.”

## What lives here

| Folder | What it does (simple) |
|--------|------------------------|
| [`api/`](api/README.md) | HTTP API for the product — login, Hatch, CRM, webhooks (FastAPI). |
| [`ingestion-worker/`](ingestion-worker/README.md) | Background jobs that **pull** Slack/Gmail/Drive data and save events to the database. |
| [`mcp-data-services/`](mcp-data-services/README.md) | **MCP servers** — standard tool interface for AI/agents to read workspace data safely. |
| [`ai-orchestrator/`](ai-orchestrator/README.md) | **LangGraph** workflows — e.g. detect skill gaps and create admin alerts (Flow B). |

## What does *not* go here

- Shared business libraries → [`packages/`](../packages/README.md)
- React UI → [`frontend/`](../frontend/README.md)
- Terraform → [`infrastructure/`](../infrastructure/README.md)

## Status

**`api/`** contains all production API code. Other app folders are scaffolds for Flow B (ingestion, MCP, orchestrator).

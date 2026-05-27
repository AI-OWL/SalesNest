# Monorepo layout (polyrepo-ready)

## Future repositories

| Monorepo folder | Future git repo | Responsibility |
|-----------------|-----------------|----------------|
| `frontend/` | salesnest-frontend | Next.js app |
| `backend/` | salesnest-backend | API, auth, DB, thin workplace shell |
| `workplace-data/` | salesnest-workplace-data | Connectors, redaction, context-pack |
| `workplace-intelligence/` | salesnest-workplace-intelligence | LangGraph, SQS worker, HITL API |
| `mcp-server/` | salesnest-mcp-server | MCP → internal HTTP |
| `shared-contracts/` | salesnest-shared-contracts | Cross-service JSON contracts |

## Package layout convention

Each Python service uses **one package folder at repo root** (no `src/package_name/` nesting):

```
workplace-data/
  workplace_data/       ← pip package
    connectors/
    core/
    redaction.py

workplace-intelligence/
  workplace_intel/      ← pip package
    agents/
    prompts/
    worker.py

mcp-server/
  mcp_server/           ← pip package
    client.py
    tools/
```

## Dependency graph

```text
shared-contracts
       ↑
workplace-data ──────────► backend (api + persistence)
       ↑                         │
       │                         │ HTTP internal
workplace-intelligence ◄────────┘
       ↑
mcp-server (HTTP only)
```

## backend/app/features/workplace/ (API shell only)

```
api/           FastAPI routes
persistence/   SQLAlchemy repositories
services/      engine, sync, publish, resume
workers/       ingestion SQS consumer
sqs/           enqueue helpers
dto.py         HTTP models (align with shared-contracts)
```

## Commands

| Process | Command |
|---------|---------|
| Backend API | `cd backend && uvicorn main:app` |
| Ingestion worker | `PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker` |
| Intelligence worker | `workplace-intelligence-worker` |
| HITL API | `workplace-intelligence-api` |
| MCP | `salesnest-mcp` |

## What was removed

- Empty scaffold dirs (`workplace-intelligence/.../checkpoints`, `retrieval`, `ranking`, etc.)
- Empty `workplace-data/.../normalization`, `storage`, per-provider empty connector folders
- Unused `mcp-server/.../auth`, `policy` placeholders
- Duplicate `src/` nesting (`src/workplace_data/...`)

## Folder documentation

Every major folder has a **`README.md`** explaining what it contains and who may import it. Python packages also use **`__init__.py` module docstrings** where helpful.

| Area | Start here |
|------|------------|
| Backend | [backend/STRUCTURE.md](../backend/STRUCTURE.md), [backend/app/features/README.md](../backend/app/features/README.md) |
| Frontend | [frontend/STRUCTURE.md](../frontend/STRUCTURE.md), [frontend/src/features/README.md](../frontend/src/features/README.md) |
| Workplace data | [workplace-data/workplace_data/README.md](../workplace-data/workplace_data/README.md) |
| Workplace intelligence | [workplace-intelligence/workplace_intel/README.md](../workplace-intelligence/workplace_intel/README.md) |
| MCP | [mcp-server/mcp_server/README.md](../mcp-server/mcp_server/README.md) |

## Docs index

- [Workplace intelligence pipeline](WORKPLACE_INTELLIGENCE_PIPELINE.md) — dev map + local run
- [Workplace data layer](architecture/workplace-data-layer.md)
- [Phase 1↔2 interlock](runbooks/phase1-phase2-interlock.md)
- [shared-contracts/README](../shared-contracts/README.md)

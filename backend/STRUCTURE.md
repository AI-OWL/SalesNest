# Backend structure guide

FastAPI application with **feature modules** under `app/features/`. Each feature owns its HTTP routes and business logic; shared SQLAlchemy models live in `app/models/`.

## Top-level layout

```
backend/
├── main.py                 # FastAPI app, router registration, CORS
├── app/
│   ├── features/           # Domain features (see app/features/README.md)
│   ├── models/             # SQLAlchemy ORM models
│   ├── core/               # Logging, shared utilities
│   ├── middleware/         # Request tracing, etc.
│   ├── prompts/            # Jinja prompt templates (non-workplace)
│   ├── services/           # Cross-feature services (LLM context, etc.)
│   └── ai_orchestrator/    # Hatch DNA course generation (separate from workplace_intel)
├── migrations/             # SQL migrations (apply in order)
├── docs/                   # Backend-specific docs
└── requirements.txt        # Includes -e ../workplace-data
```

## Standard feature module

Most features follow:

```
app/features/{name}/
├── routes.py      # FastAPI router
├── engine.py      # Business logic (optional name: service.py)
├── data.py        # DB queries
└── dto.py         # Pydantic request/response models
```

Register the router in `main.py` with prefix `/api/...`.

## Workplace platform (split across monorepo)

Workplace is special: API shell stays here; libraries live in sibling folders.

| Layer | Location |
|-------|----------|
| HTTP + auth + Postgres | `app/features/workplace/` — see [README](app/features/workplace/README.md) |
| Connectors + redaction | `workplace-data/` package |
| LangGraph agents | `workplace-intelligence/` package |
| MCP tools | `mcp-server/` |

## Running workers

```bash
# API
uvicorn main:app --reload

# Workplace ingestion SQS
PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker
```

Intelligence worker runs from `workplace-intelligence/` package, not from `backend/`.

## Related docs

- [app/features/README.md](app/features/README.md) — feature catalog
- [app/models/README.md](app/models/README.md) — database models
- [migrations/README.md](migrations/README.md) — SQL files
- [docs/WORKPLACE_INGESTION_SETUP.md](docs/WORKPLACE_INGESTION_SETUP.md)

# apps/api/app/

Python application code for the FastAPI API (today’s production backend).

| Folder | Simple purpose |
|--------|----------------|
| [`features/`](features/) | Product areas — each folder is routes + services (auth, hatch, crm, training, …). |
| [`models/`](models/) | Database tables (SQLAlchemy). |
| [`ai_orchestrator/`](ai_orchestrator/) | Hatch/course AI helpers and graphs (migrating toward [`apps/ai-orchestrator`](../../apps/ai-orchestrator/README.md)). |
| [`services/`](services/) | Cross-cutting services (email, social, etc.). |
| [`middleware/`](middleware/) | Request tracing, CORS helpers. |
| [`core/`](core/) | Logging, HTTP helpers. |

Entry point: [`../main.py`](../main.py).

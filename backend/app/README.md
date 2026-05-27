# `app/`

Python application package for the SalesNest FastAPI backend.

| Folder | Purpose |
|--------|---------|
| [`features/`](features/README.md) | Product domains — each subfolder is a feature module |
| [`models/`](models/README.md) | SQLAlchemy models (shared across features) |
| [`core/`](core/README.md) | Logging, config helpers |
| [`middleware/`](middleware/README.md) | ASGI middleware (tracing, etc.) |
| [`prompts/`](prompts/README.md) | Jinja2 templates for LLM prompts (training, Hatch, etc.) |
| [`services/`](services/README.md) | Cross-cutting services (e.g. company LLM context) |
| [`ai_orchestrator/`](ai_orchestrator/README.md) | Hatch course/DNA generation orchestration (not workplace Phase 2) |

Entry point: [`../main.py`](../main.py) imports routers from `features/*/routes.py`.

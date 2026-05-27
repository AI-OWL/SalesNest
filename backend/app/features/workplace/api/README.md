# `api/`

FastAPI **routers** for workplace — registered in `main.py`.

| File | Prefix / audience |
|------|-------------------|
| `routes.py` | `/api/workplace` — user-facing: OAuth, connections, sync, events |
| `internal_routes.py` | `/api/internal/workplace` — service token; context-pack, events (MCP, workers) |
| `intelligence_routes.py` | `/api/workplace` + internal mirrors — intelligence runs, resume callback |

## Rules

- Thin handlers: validate auth → call `services/` or `persistence/`.
- No direct provider HTTP calls — use `workplace_data` via services.

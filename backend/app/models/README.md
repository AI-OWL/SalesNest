# `models/`

SQLAlchemy ORM models — **shared database tables** used by one or more features.

## Conventions

- One file per table group (e.g. `workplace_events.py`, `company_dna.py`).
- Import models in `models/__init__.py` for Alembic/migrations discovery.
- Migrations live in [`../../migrations/`](../../migrations/README.md), not here.

## Workplace-related models

| Model file | Table(s) |
|------------|----------|
| `workplace_connections.py` | OAuth connections per org/provider |
| `workplace_events.py` | Ingested, redacted messages |
| `workplace_ingestion_jobs.py` | Sync job status |
| `workplace_intelligence_runs.py` | Phase 2 agent run tracking |

Used by `app/features/workplace/persistence/`.

## Rules

- No FastAPI routes in this folder.
- No HTTP or business logic — only schema definitions and relationships.

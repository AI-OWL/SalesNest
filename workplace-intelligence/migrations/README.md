# `migrations/`

SQL for **LangGraph Postgres checkpointer** and `workplace_intelligence_runs` status enum.

Apply to the same database the worker uses (`INTELLIGENCE_DB_URI`).

Canonical copies also exist under `backend/migrations/workplace_intelligence_phase2*.sql` for core-backend deploys — keep both in sync when changing schema.

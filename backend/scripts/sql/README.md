# SQL maintenance scripts

Run these manually against **staging** first, then **production**, using a Postgres connection string (not the SQLAlchemy `postgresql+psycopg2://` form).

| File | Purpose |
|------|---------|
| `001_training_sessions_list_indexes.sql` | `CREATE INDEX CONCURRENTLY` for session list queries + `ANALYZE` (use **psql**; fails in many SQL UIs with error 25001) |
| `001b_training_sessions_list_indexes_no_concurrent.sql` | Same indexes **without** `CONCURRENTLY` — safe to run whole file in **Supabase SQL Editor** (short lock on `training_sessions`) |

**Supabase SQL Editor:** If you see `25001` / transaction block, use **`001b_...sql`** or run **`001_...sql`** via **`psql`** against your pooler URL.

**Validate:** See `docs/PERFORMANCE_DATABASE.md` for `EXPLAIN (ANALYZE, BUFFERS)` examples.

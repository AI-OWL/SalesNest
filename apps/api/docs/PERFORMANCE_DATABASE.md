# Database performance (PostgreSQL / Supabase)

## Training session list indexes (run in staging, then production)

The API lists a user’s sessions with `WHERE user_id = ? ORDER BY started_at DESC` (see `TrainingData.get_sessions_by_user`).  
Export uses `ORDER BY created_at DESC`.

**Script:** `scripts/sql/001_training_sessions_list_indexes.sql`

It creates:

- `ix_training_sessions_user_id_started_at` on `(user_id, started_at DESC)`
- `ix_training_sessions_user_id_created_at` on `(user_id, created_at DESC)`

Then runs `ANALYZE public.training_sessions`.

### How to run safely

1. **CONCURRENTLY** must not run inside a transaction block.
2. **psql** (recommended): use a `postgresql://` URL (strip `+psycopg2` if copied from SQLAlchemy).

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f scripts/sql/001_training_sessions_list_indexes.sql
```

If your client wraps the whole file in one transaction, **run each statement separately** (Supabase SQL Editor: one `CREATE INDEX CONCURRENTLY` per execution, then `ANALYZE`).

3. After deploy, confirm indexes exist:

```sql
SELECT indexname, indexdef
FROM pg_indexes
WHERE tablename = 'training_sessions'
  AND indexname LIKE 'ix_training_sessions_user_id%';
```

### Replacing an older ASC-only index

If `ix_training_sessions_user_id_created_at` already exists **without** `DESC` on the second column, `CREATE INDEX CONCURRENTLY IF NOT EXISTS` will **not** change it. To upgrade:

```sql
DROP INDEX CONCURRENTLY IF EXISTS public.ix_training_sessions_user_id_created_at;
-- then run the CREATE INDEX for created_at from 001_training_sessions_list_indexes.sql
```

Do the same for `started_at` only if an older conflicting index exists.

---

## Validate with `EXPLAIN (ANALYZE, BUFFERS)`

Replace `:user_uuid` with a real `profiles.id` that has many sessions (use staging data).

### Heaviest list shape (matches list-by-user + sort)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.id, t.started_at, t.status
FROM public.training_sessions t
WHERE t.user_id = :user_uuid::uuid
ORDER BY t.started_at DESC
LIMIT 100;
```

**Good:** `Index Scan` using `ix_training_sessions_user_id_started_at` (or backward scan on a compatible btree), low `Buffers: shared hit=...`, no `Seq Scan` on the full table.

### Export / created_at ordering

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.id, t.created_at, t.status
FROM public.training_sessions t
WHERE t.user_id = :user_uuid::uuid
ORDER BY t.created_at DESC
LIMIT 500;
```

**Good:** index use on `(user_id, created_at DESC)`.

### Closer to ORM (joins; still driven by session filter)

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT t.id, t.started_at, s.overall_score
FROM public.training_sessions t
LEFT JOIN public.session_scores s ON s.session_id = t.id
WHERE t.user_id = :user_uuid::uuid
ORDER BY t.started_at DESC
LIMIT 100;
```

Expect the planner to use the session index for the `training_sessions` leg; join cost depends on `session_scores` indexes.

---

## Leaderboard / aggregates

For very large `profiles` × `user_gamification` datasets, consider:

- A **materialized view** refreshed on a schedule (e.g. every 1–5 minutes) that pre-joins leaderboard columns, with indexes on `(xp_total DESC, total_sessions DESC)`.
- Or a **rollup table** updated on XP events (more write amplification, fastest reads).

This is optional until `EXPLAIN` shows sequential scans or high cost on `/api/gamification/leaderboard`.

## Archival

Old `training_sessions` / `session_transcripts` rows widen tables and indexes. When retention policy allows:

1. Move rows older than N months to an `archive_training_sessions` table or object storage.
2. Keep hot queries scoped to recent data (`WHERE created_at > now() - interval '18 months'`).

## Supabase pooler

Use the **transaction pooler** connection string for many short-lived server connections. Align `DB_POOL_SIZE` and `DB_MAX_OVERFLOW` in `.env` with:

- Supabase max client connections
- Number of uvicorn workers × typical concurrent requests per worker

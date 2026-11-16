# Database debugging
Base: `.agents/shared/debugging-method.md`.
## Slow query workflow
1. Capture the exact query + parameters (slow log / pg_stat_statements). Reproduce on realistic data.
2. `EXPLAIN (ANALYZE, BUFFERS)`. Compare estimated vs actual rows (stats stale? correlated columns?). Find the node with the most time/rows removed.
3. Fixes by cause: missing/wrong index or column order; non-sargable predicate (function on column, implicit cast, leading wildcard); OFFSET deep paging; N+1 from app; huge sort/hash spilling to disk; outdated stats (ANALYZE); join explosion; low-selectivity index ignored.
4. Re-measure; check write cost of any new index.
## Other failure classes -> checks
- Lock contention/deadlock: pg_locks/blocking pids, long transactions, idle in transaction, inconsistent lock order, DDL waiting behind a long query (set lock_timeout).
- Connection exhaustion: pool size x instances, leaked connections, no pooler, slow queries holding connections.
- Bloat/vacuum: dead tuples, autovacuum lagging, long transactions blocking cleanup, wraparound warnings.
- Replication lag: heavy writes, long queries on replica (conflicts), network, replica under-provisioned; read-your-writes bugs from lag.
- Wrong results: NULL semantics in NOT IN/joins, duplicate join fan-out, timezone/DST, collation/case, rounding/float, isolation anomaly, migration backfill bug.
- Migration incident: table rewrite/lock, long backfill, failed halfway (partial state), app/DB version skew; use expand/contract; restore plan.
- Disk full: WAL retention/slot stuck, temp files, unbounded table/log growth.
- Data corruption/loss: stop writes, snapshot, PITR to just before incident, verify on a copy first.
Tools: EXPLAIN, pg_stat_statements, pg_stat_activity, pg_locks, slow log, auto_explain, iostat, backup restore tests.
Close: Query/symptom / Plan finding / Root cause / Fix + new index or rewrite / Before-after numbers / Prevention.

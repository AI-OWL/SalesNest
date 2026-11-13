# Backend debugging
Base: `.agents/shared/debugging-method.md`.
## Triage order
1. Get one failing request: requestId, timestamp, user/tenant, payload, response. Reproduce with curl against the same env.
2. Follow the trace: gateway -> app log -> downstream calls -> DB queries -> queue consumers. Find where time or correctness is lost.
3. Compare with a passing request: differ input, user, data, version, env.
## Failure classes -> checks
- 5xx spike: recent deploy/config/flag? dependency down? pool exhausted? OOM/restarts? cluster errors by endpoint/tenant.
- 4xx surprise: validation mismatch, token expiry/clock skew, proxy stripping headers/CORS, content-type/charset, body size limits.
- Slow: N+1 (query count per request), missing index (EXPLAIN), lock waits, slow third party without timeout, huge payload serialization, GC pauses, blocked event loop/threads, cold starts.
- Intermittent: races, non-idempotent retries, cache staleness, one bad node behind the LB, time-dependent logic, shared mutable state, connection leaks.
- Wrong data: transaction boundaries, partial writes, timezone/rounding/float money, NULL semantics, enum drift, stale replica reads, double-processed messages.
- Queues: poison message loop, visibility timeout shorter than job time, no DLQ, ordering assumptions, backlog growth.
- Memory/CPU: heap/CPU profile, unbounded caches, open handles, large result sets in memory.
- Auth: missing ownership check (IDOR), token audience/issuer, refresh race, stale role cache.
- Works locally, not prod: env/config diff, versions, data volume, network policy/DNS, TLS, timezone, concurrency level.
Tools: structured log queries, trace viewer, EXPLAIN ANALYZE, debugger, pprof/py-spy/clinic.js, replay tests.
Fix with a failing integration test; add the log/metric/alert that would have caught it. Close: Cause / Fix / Prevention.

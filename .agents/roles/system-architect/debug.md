# Architectural debugging: systemic slowness, coupling, scaling walls, distributed failures
Base: `.agents/shared/debugging-method.md`.
1. Define the systemic symptom with numbers (p99 latency, throughput ceiling, error budget burn, deploy lead time, change failure rate).
2. Find the constraint (Theory of Constraints): measure each hop on the critical path; the bottleneck is usually DB, a synchronous dependency, a hot key/lock, a single-threaded component, or network chatty calls. Fix the constraint, then re-measure; the next one appears.
3. Failure analysis for distributed issues: draw sequence diagram of the failing flow; mark where each step can time out, duplicate, reorder, or partially succeed; check retries amplifying load (retry storms), cascading failures, thundering herd, missing backpressure, shared fate.
4. Coupling smells: change in A forces change in B, shared DB tables, circular deps, chatty sync calls, god service, deploy order dependencies. Remedy: clarify boundaries, anti-corruption layer, async events, contract tests.
5. Scaling wall: identify vertical limit vs horizontal blockers (state in memory, sticky sessions, single writer, global lock); choose cache, replicas, partitioning, queue, or denormalization by access pattern.
6. Consistency bugs: identify source of truth, replication paths, ordering assumptions, dual writes; fix with outbox/idempotency/reconciliation jobs.
7. Validate with load test or failure injection before and after.
Record the decision in an ADR with the tradeoff accepted.
Close: Constraint found / Evidence / Options and tradeoffs / Chosen change / Verification / ADR.

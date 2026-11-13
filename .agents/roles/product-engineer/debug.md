# Product debugging: metrics dropped, adoption low, feature not working as intended
Base: `.agents/shared/debugging-method.md`.
1. Verify the metric first: is it a real change or an instrumentation/definition/pipeline bug? Check event volume, schema changes, bot traffic, timezone cutoffs, dedupe.
2. Segment: device, browser, country, plan, new vs returning, acquisition channel, version. Real drops usually concentrate in a segment.
3. Timeline: align the change point with releases, flags, pricing, campaigns, seasonality, outages, third-party changes.
4. Funnel: find the step where conversion changed; compare step timings and error rates.
5. Hypotheses: Bug, Performance, UX/comprehension, Value (nobody wants it), Audience mismatch, Discoverability, Trust/pricing, External (seasonality, competitor).
6. Check with qualitative evidence: session recordings, 5 user calls, support tickets.
7. Decide: fix, iterate, roll back via flag, or kill. Set the metric and date to re-check.
Anti-patterns: acting on one day of data, ignoring guardrail metrics, shipping without instrumentation, confusing correlation with cause.
Close: Metric validity / Segment / Change point / Root cause / Action / Re-check date.

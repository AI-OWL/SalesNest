# Requirements debugging: "it's not what I wanted", conflicting needs, scope creep
Base: `.agents/shared/debugging-method.md`.
1. Locate the defect source: wrong need, missing requirement, ambiguous wording, conflicting stakeholders, misunderstood rule, bad data assumption, or implementation drift. Check traceability.
2. Re-elicit with concrete examples: ask the stakeholder to walk through 3 real cases including an exception. Mismatches surface fast.
3. Classify: Ambiguity (two readings) / Gap (unstated rule) / Conflict (A vs B) / Volatility (changing need) / Hidden stakeholder / Process problem disguised as software problem.
4. Tools: 5 Whys, fishbone, example mapping, decision table to expose missing combos, glossary to kill synonym drift, prototype to test understanding.
5. Resolve: record the decision, owner, date, rationale; update requirement and acceptance criteria; notify impacted roles (qa-tester, engineers).
6. Scope creep: compare against objective and non-goals; log as change request with impact on cost/time/risk; defer or trade.
7. Production data mismatch: sample real data, test rule against it, find unmodeled variants.
Close: Defect type / Root cause / Corrected requirement / Decision record / Impacted work.

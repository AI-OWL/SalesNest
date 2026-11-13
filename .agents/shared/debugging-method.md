# Shared debugging method (every role's debug.md builds on this)
1. Define failure: expected vs actual, exact error, who/when/how often, since when, what changed (code, data, config, deps, traffic, infra).
2. Reproduce; shrink to the smallest repro. Can't reproduce -> add instrumentation, don't theorize.
3. Locate the layer: user -> UI -> network -> API -> service -> DB -> infra -> third party. Check real data at each boundary.
4. Write 3+ hypotheses ranked by (likelihood x cheapness to test). Say what result would falsify each.
5. Change ONE variable at a time. Keep a 3-line evidence log.
6. Root cause via 5 whys. Silencing a symptom is not a fix.
7. Minimal fix + regression test that fails before, passes after.
8. Blast radius: same bug class elsewhere? data to repair? alert/log to add?
9. Close with: Cause / Fix / Prevention.
Techniques: git bisect, differential debugging (working vs broken), read the first frame in YOUR code, log real values, suspect time/encoding/null/cache/race/env for heisenbugs, stuck >30 min -> re-question assumptions.

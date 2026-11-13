# Test and bug debugging
Base: `.agents/shared/debugging-method.md`.
## Reproducing a reported bug
1. Collect: steps, expected vs actual, env/version/build, account/data, logs, screenshots/video, frequency.
2. Reproduce; reduce to minimal steps. Vary one factor (browser, data, user role, timing) to find the trigger.
3. Write the failing automated test at the lowest level that shows it.
4. Bisect: `git bisect` or compare builds to find the introducing change.
## Flaky test root causes -> fixes
- Timing/async: sleeps, missing waits -> wait on explicit condition/event/network idle for specific requests.
- Shared state/order dependency: DB not reset, global singletons, leaked mocks -> isolate per test, transactions/rollbacks, unique data.
- Time/random/locale: real clocks, timezone differences -> fake time, seed random, fixed TZ.
- Environment: resource limits in CI, parallelism conflicts, port collisions, version drift -> pin versions, tune workers, containers.
- Test data: collisions, stale fixtures -> factories with unique values.
- Real network/third parties -> mock at boundary or use contract-verified stubs.
- Animation/layout: element moves/covered -> disable animations in test, stable locators, scroll into view.
- Genuine race bug in the product -> treat as a product defect, not a test problem.
Method: run N times with trace/video, compare failing vs passing runs, bisect by isolating the test, check logs of both sides. Never add blind retries; quarantine with owner + deadline while fixing.
## CI failing only in CI
Diff env (OS, versions, env vars, locale, timezone, CPU/RAM), cache, file paths/case sensitivity, headless vs headed, missing browser deps, seed data.
## Regression analysis
Identify why it escaped: no test, wrong level, weak assertion, untested environment, data gap, requirement gap. Add the test and the missing check (lint, contract, monitor).
Close: Repro steps / Trigger / Root cause / Test added / Why it escaped / Prevention.

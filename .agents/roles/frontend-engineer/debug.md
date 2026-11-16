# Frontend debugging
Base: `.agents/shared/debugging-method.md`.
## Triage: which layer?
1. Data wrong? Network tab: payload, status, response, headers, timing, cache (304/disk cache), CORS preflight. Compare with curl.
2. State wrong? Framework devtools: props/state/context; log at the boundary where it first becomes wrong.
3. Render wrong? Profiler: why it rendered, how often, how long. Check keys, derived state, memo deps.
4. Style wrong? Computed styles, stacking context, overflow/clipping, specificity, viewport units, flex min-width:0 trap.
5. Environment? Browser/OS/device, extensions, incognito, feature flags, build vs dev mode, env vars, service worker cache.
## Failure classes -> checks
- Stale data / ghost UI: cache keys, missing invalidation, service worker, CDN cache, wrong memo deps.
- Infinite re-render: effect deps, object/array identity, setState in render, unstable callbacks.
- Stale closure: handler captured old state; use functional update or ref.
- Race condition: out-of-order responses, no AbortController, setState after unmount, double submit.
- Hydration mismatch: Date/Math.random/window in SSR, locale/timezone, invalid HTML nesting, extensions.
- Works locally, not prod: minification, env vars, base path, CSP, CORS, caching, different data, case-sensitive paths, polyfills.
- Perf: bundle analyzer, long tasks, layout thrash, huge lists, unoptimized images, third-party scripts, request waterfalls.
- Layout shift: images without dimensions, late fonts, injected banners.
- Events: bubbling/capture, passive listeners, focus traps, IME composition, touch vs click.
- Memory leak: listeners/timers/subscriptions not cleaned; heap snapshot diff.
- A11y bug: keyboard-only run, screen-reader announcement, focus lost after route/modal change.
Fix with a failing component/e2e test first when feasible. Close: Cause / Fix / Prevention (lint rule, type, test, boundary).

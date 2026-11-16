# Security debugging: vulnerability triage and incident response
Base: `.agents/shared/debugging-method.md`.
## Vulnerability triage
1. Reproduce safely in a non-prod environment; confirm exploitability and preconditions (auth needed? user interaction? network position?).
2. Assess: reachability in our code, data exposed, privilege gained, blast radius, existing mitigations. Score with CVSS but adjust for context.
3. Find the root cause class (missing authz, unsanitized sink, trust of client data, misconfig, vulnerable dependency) and search the codebase for the same pattern.
4. Fix at the right layer (central authz/validation/encoding over per-endpoint patches), add a regression test that proves the exploit fails, update dependencies, add detection.
5. Report: severity, exploit steps, fix, timeline, whether data was accessed (check logs).
## Dependency alert
Is the vulnerable function reachable? Is it runtime or dev-only? Is a patched version available? Pin/upgrade, or mitigate (config/WAF) if no patch.
## Suspected incident (act in this order)
1. Contain: revoke/rotate exposed credentials and tokens, disable compromised accounts, block IPs/keys, isolate hosts, flip kill switches. Preserve evidence (snapshots, logs) before wiping.
2. Scope: timeline from logs (authn events, API access, cloud audit trail, DB access, outbound traffic); which data/accounts/systems; initial access vector.
3. Eradicate: remove persistence, patch root cause, rotate ALL secrets in the blast radius, rebuild from clean images.
4. Recover: restore from known-good, monitor closely, staged re-enable.
5. Communicate: internal, users, regulators (legal clock e.g. GDPR 72h) with facts only.
6. Postmortem: root cause, detection gap, control improvements, owners.
## Common root causes -> checks
- Leaked secret: git history scan, logs, client bundle, CI variables; rotate, then purge.
- IDOR/broken authz: replay requests across users/tenants/roles; centralize checks.
- Injection/XSS: trace user input to sink; parameterize/encode; add CSP.
- SSRF: block internal ranges/metadata endpoint, allow-list destinations, IMDSv2.
- Account takeover: credential stuffing (rate limit, MFA), weak recovery flow, session fixation, token theft.
- Misconfigured cloud: public storage, over-broad IAM, open security groups; audit with CSPM and fix via IaC.
Close: Vulnerability class / Evidence / Impact / Fix / Regression test / Detection / Prevention.

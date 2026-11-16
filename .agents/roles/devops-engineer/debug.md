# DevOps debugging
Base: `.agents/shared/debugging-method.md`. Incident rule: mitigate first (roll back, flag off, scale, fail over), diagnose second, then root cause.
## Triage
1. What changed? deploy, config, flag, infra apply, cert expiry, quota, dependency, traffic, cron. `git log`, deploy history, cloud audit trail.
2. Blast radius: one pod/node/AZ/region/tenant/all? Golden signals: latency, traffic, errors, saturation.
3. Pull logs/metrics/traces for the window; compare to baseline.
## Failure classes -> checks
- Pipeline fails: reproduce locally in same image, cache poisoning, flaky test vs real failure, secret/permission missing, version drift, runner disk/memory, rate limits (registry/API).
- Container crash loop: `logs --previous`, exit code (137 = OOM/kill, 139 segfault, 1 app error), env/config missing, readiness vs liveness misconfig, entrypoint/permissions, read-only FS, non-root issues.
- K8s: describe events, ImagePullBackOff (auth/tag), Pending (resources/taints/PVC), CrashLoopBackOff, OOMKilled (limits), probes failing, DNS (CoreDNS), service selector mismatch, ingress/TLS, HPA not scaling (metrics server).
- Deploy succeeded but broken: config/secret not mounted, migration not run/ordered wrong, health check lies, old version still serving (cache/LB draining), feature flag state.
- Latency/saturation: CPU throttling, memory pressure/swap, noisy neighbor, connection limits, DB pool, disk IOPS, network bandwidth, autoscaling lag.
- Cost spike: new resource/untagged, egress, logs volume, NAT gateway, autoscaling loop, forgotten environment.
- Cert/DNS: expiry, wrong record/TTL, propagation, chain issues (with network-engineer).
- Terraform: state lock, drift, dependency cycle, provider version, IAM missing; plan before apply, never force without reading plan.
Tools: kubectl, docker, journalctl, top/htop, iostat, df, dig, curl -v, cloud CLI, trace/log explorers.
After: blameless postmortem: timeline, impact, root cause, what worked, actions (detect, mitigate, prevent) with owners.
Close: Mitigation / Root cause / Detection gap / Prevention.

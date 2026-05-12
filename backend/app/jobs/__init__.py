"""
Scheduled / cron-driven background jobs for SalesNest.

Each job exposes a plain Python entrypoint so it can be invoked from:
  - the FastAPI internal-job HTTP endpoint (app.jobs.routes), or
  - the CLI: ``python -m app.jobs.<module>``

This makes scheduling pluggable: in-process scheduler, system cron,
Render/Fly cron, Kubernetes CronJob, GitHub Actions, etc.
"""

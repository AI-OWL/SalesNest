# ingestion-worker

Background heartbeat that polls `watch_enabled` workspace connections and runs pull sync.

## Run

```bash
cd apps/api && source venv/bin/activate
python ../ingestion-worker/run_worker.py
```

Uses `WorkspaceIngestionService` from `apps/api/app/features/workspace/` and connectors from `apps/api/app/workspace/`.

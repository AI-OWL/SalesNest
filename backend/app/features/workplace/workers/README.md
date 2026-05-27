# `workers/`

Long-running **processes** (not part of the uvicorn web process).

| File | Run command |
|------|-------------|
| `ingestion_worker.py` | `PYTHONPATH=. python -m app.features.workplace.workers.ingestion_worker` |

Polls `WORKPLACE_INGESTION_SQS_QUEUE_URL`, invokes `services/engine.py` per message.

See [backend/docs/WORKPLACE_INGESTION_SETUP.md](../../../../docs/WORKPLACE_INGESTION_SETUP.md).

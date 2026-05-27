# `sqs/`

AWS SQS **publishers and helpers** for workplace async pipelines.

| File | Queue purpose |
|------|----------------|
| `ingestion_sqs.py` | Enqueue sync jobs after OAuth or manual refresh |
| `intelligence_sqs.py` | Enqueue Phase 2 intelligence runs after new events |

## Rules

- Message body shapes should match `shared-contracts` where defined.
- Consumers: `workers/ingestion_worker.py` (backend), `workplace_intel/worker.py` (separate package).

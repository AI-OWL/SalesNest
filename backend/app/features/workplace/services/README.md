# `services/`

**Business logic** for workplace ingestion and intelligence orchestration.

| File | Responsibility |
|------|----------------|
| `engine.py` | Ingestion: map provider payloads → redact → persist → enqueue intelligence |
| `sync_providers.py` | Pull messages from Slack/Gmail/Outlook/Teams |
| `post_connect.py` | After OAuth: default allowlists + kick off background sync |
| `intelligence_context.py` | Build context-pack for agents |
| `intelligence_publish.py` | On HITL approve: write DNA insights + draft Hatch modules |
| `intelligence_resume.py` | Proxy resume to `workplace-intelligence` HTTP API |

## Dependencies

- `workplace_data` package for connectors, redaction, context pack
- `persistence/` for DB
- `sqs/` for async queues

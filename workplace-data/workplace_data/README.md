# `workplace_data` package

Python package for **Phase 1 workplace ingestion** (installable via `pip install -e workplace-data`).

## Subfolders

| Folder / file | Purpose |
|---------------|---------|
| [`connectors/`](connectors/README.md) | HTTP clients for Slack, Google (Gmail), Microsoft (Outlook/Teams) |
| [`core/`](core/README.md) | Provider registry, OAuth settings, context-pack builder |
| [`redaction.py`](redaction.py) | PII redaction before events are stored or sent to agents |

## Who imports this

- `backend/app/features/workplace/services/` — sync engine, OAuth
- Tests in `workplace-data/tests/`

## Who must NOT import this

- `workplace-intelligence/` (reads data via backend HTTP API only)
- `mcp-server/` (HTTP to backend only)

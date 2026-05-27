# workplace-data

**Phase 1** — ingest Slack, Gmail, Outlook, Teams; redact PII; build agent context-packs.

Future repo: `salesnest-workplace-data`

Package-level docs: **[workplace_data/README.md](workplace_data/README.md)** (per-subfolder READMEs under `connectors/`, `core/`).

## Folder layout

```
workplace-data/
├── workplace_data/          # Python package (pip install -e .)
│   ├── connectors/          # slack.py, google.py, microsoft.py
│   ├── core/                # providers, settings, context_pack
│   └── redaction.py
├── migrations/              # SQL pointers (canonical copy in backend/)
├── tests/
├── pyproject.toml
└── README.md
```

No `src/` wrapper — one package folder at repo root.

## Install

```bash
pip install -e workplace-data
```

## Usage

```python
from workplace_data import build_agent_context_pack, redact_text
from workplace_data.connectors import SlackClient
from workplace_data.core.providers import list_provider_ids
```

## What does NOT live here

| Concern | Location |
|---------|----------|
| FastAPI routes, OAuth callbacks | `backend/app/features/workplace/api/` |
| Postgres models & migrations | `backend/migrations/` |
| LangGraph agents | `workplace-intelligence/` |
| MCP protocol | `mcp-server/` |

## Data flow

```text
Provider APIs → connectors/ → backend sync → Postgres
                                    ↓
                         core/context_pack.py → Phase 2 / MCP
```

# workplace-intelligence

**Phase 2** — LangGraph multi-agent analysis, SQS worker, human-in-the-loop resume API.

Future repo: `salesnest-workplace-intelligence`

Package-level docs: **[workplace_intel/README.md](workplace_intel/README.md)** (`agents/`, `prompts/` each have a README).

## Folder layout

```
workplace-intelligence/
├── workplace_intel/           # Python package
│   ├── agents/                # orchestrator.py, schemas.py
│   ├── prompts/               # system.py — edit LLM prompts here
│   ├── worker.py              # SQS consumer
│   ├── http_api.py            # POST /resume (HITL)
│   ├── config.py
│   └── message_contract.py
├── migrations/                # LangGraph checkpoint SQL
├── tests/
└── pyproject.toml
```

Empty scaffold folders (`checkpoints/`, `retrieval/`, etc.) were removed — checkpoints use LangGraph Postgres saver, not local code.

## Install & run

```bash
pip install -e workplace-intelligence
cp .env.example .env

workplace-intelligence-worker    # SQS → context-pack → graph
workplace-intelligence-api       # HITL resume HTTP
```

## Air-gap

Never call Gmail/Slack/Microsoft from this package. Read data only via:

`GET {CORE_BACKEND_URL}/api/internal/workplace/context-pack`

## Prompts

Edit agent instructions in `workplace_intel/prompts/system.py`, not scattered in graph nodes.

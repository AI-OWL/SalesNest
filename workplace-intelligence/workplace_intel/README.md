# `workplace_intel` package

**Phase 2** multi-agent workplace intelligence (LangGraph).

## Subfolders

| Path | Purpose |
|------|---------|
| [`agents/`](agents/README.md) | LangGraph graph, structured LLM schemas |
| [`prompts/`](prompts/README.md) | System prompts — edit here when tuning agents |
| `worker.py` | SQS consumer: context-pack → graph → callback |
| `http_api.py` | `POST /resume` for human-in-the-loop |
| `config.py` | Environment variables |
| `message_contract.py` | Parses SQS message bodies |
| `time_window.py` | Relative windows (`last_24h`, etc.) |
| `logging_config.py` | structlog setup |

## Air-gap

This package must **never** import `workplace_data.connectors` or call Slack/Gmail APIs. Data enters only through the backend internal context-pack HTTP API.

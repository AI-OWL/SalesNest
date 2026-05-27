# Workplace feature (backend API shell)

This folder is the **FastAPI integration layer** only. Domain logic lives in sibling monorepo packages.

See [docs/MONOREPO_LAYOUT.md](../../../../docs/MONOREPO_LAYOUT.md).

## Structure

| Path | Role |
|------|------|
| `api/` | Admin + internal HTTP routes |
| `persistence/` | SQLAlchemy repositories |
| `services/` | Engine, sync, intelligence publish/resume |
| `workers/` | Ingestion SQS consumer |
| `sqs/` | SQS message enqueue |
| `dto.py` | Request/response models |
| `service_auth.py` | Internal service token |

## Related packages

- `workplace-data/` — connectors, redaction, `build_agent_context_pack`
- `workplace-intelligence/` — LangGraph worker + HITL API
- `mcp-server/` — MCP tools
- `shared-contracts/` — JSON contracts

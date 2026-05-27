"""
Workplace feature — API shell in backend; domain code in sibling packages.

Packages (future separate repos):
  workplace-data/          Phase 1 connectors, redaction, context-pack
  workplace-intelligence/  Phase 2 LangGraph worker + HITL API
  shared-contracts/        Cross-service JSON contracts
  mcp-server/              MCP tools (HTTP → internal API)

Layout under this folder:
  api/           FastAPI routes (admin + internal)
  persistence/   SQLAlchemy repositories
  services/      Orchestration (engine, sync, publish, resume)
  workers/       SQS ingestion worker entrypoint
  sqs/           SQS enqueue helpers
  dto.py         HTTP DTOs (move to shared-contracts over time)
  service_auth.py
  event_mapping.py
"""

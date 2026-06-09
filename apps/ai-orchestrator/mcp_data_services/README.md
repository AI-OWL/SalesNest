# MCP data services (in-process)

Protocol-driven integration connectors for LangGraph nodes and workspace ingestion.

| Module | Description |
|--------|-------------|
| `client_factory.py` | Instantiates MCP ClientSessions over stdio/SSE |
| `slack_mcp_server.py` | Tools such as `get_thread_history` (stub definitions) |
| `gdrive_mcp_server.py` | Tools such as `read_file_content` (wraps Google Drive connector) |

Standalone stdio servers live in **`apps/mcp-data-services/`** (`python -m salesnest_mcp --server google_drive`).

`context_fetcher` currently reads `AgentMemoryService` chunks; wire `client_factory` here when MCP sessions are enabled in production.

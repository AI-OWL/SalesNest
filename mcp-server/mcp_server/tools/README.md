# `tools/`

MCP tool handlers registered on the FastMCP server.

| File | Tools defined |
|------|----------------|
| `workplace.py` | `workplace_get_context_pack`, `workplace_get_org_context`, `workplace_list_intelligence_runs`, `workplace_get_intelligence_run`, `workplace_list_events`, `workplace_get_thread`, `workplace_list_connections` |

Each tool calls `WorkplaceApiClient` and returns JSON strings for the MCP host (e.g. Cursor).

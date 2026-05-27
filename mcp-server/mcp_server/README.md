# `mcp_server` package

MCP server that exposes **read-only workplace tools** over HTTP to the SalesNest backend.

| File | Role |
|------|------|
| `server.py` | FastMCP entrypoint — registers tools and runs stdio server |
| `client.py` | `WorkplaceApiClient` — authenticated HTTP to `/api/internal/workplace*` |
| `config.py` | `SALESNEST_API_URL`, `SALESNEST_WORKPLACE_SERVICE_TOKEN` |
| [`tools/`](tools/README.md) | MCP tool definitions |

## Design

No business logic, no provider SDKs, no Postgres. If you need new data, add a backend internal route first, then a thin tool in `tools/`.

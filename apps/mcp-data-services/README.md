# apps/mcp-data-services/

**MCP tool servers** — industry-standard way for AI tools to call workspace integrations.

## In simple words

[MCP (Model Context Protocol)](https://modelcontextprotocol.io/) is like USB for AI tools:  
each server exposes named tools (`slack_list_channels`, `gmail_fetch_threads`) with JSON inputs/outputs.

- **Cursor / Claude Desktop** can attach these servers for debugging  
- **LangGraph** *may* call tools during experiments  
- **Production bulk sync** usually uses `packages/connectors` directly in `ingestion-worker` (faster than MCP stdio)

## What belongs here

- MCP server processes (stdio or SSE)  
- Tool definitions and routing  
- **Auth delegation** — load OAuth tokens by `connection_id`; never put secrets in `.mcp.json`

## What does *not* belong here

- Business rules (“create admin alert”)  
- Direct Postgres writes for patterns/alerts  
- FastAPI routes  

## Planned layout

```text
apps/mcp-data-services/
  src/salesnest_mcp/
    host.py              # route tool → connector
    servers/
      slack_server.py
      gmail_server.py
      stub_server.py     # local dev without real APIs
```

## Depends on

- [`packages/connectors`](../../packages/connectors/README.md) — real API calls  

## Local config

Root [`.mcp.json`](../../.mcp.json) points editors at these servers (when implemented).

## Status

**Scaffold only.**

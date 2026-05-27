# mcp-server

MCP tool server — exposes workplace APIs to AI clients (Cursor, agents).

Future repo: `salesnest-mcp-server`

Package-level docs: **[mcp_server/README.md](mcp_server/README.md)** (`tools/README.md` for tool list).

## Folder layout

```
mcp-server/
├── mcp_server/                # Python package (no src/ wrapper)
│   ├── client.py              # HTTP client → backend internal APIs
│   ├── config.py
│   ├── server.py              # entrypoint
│   └── tools/
│       └── workplace.py       # all MCP tool definitions
├── tests/
└── pyproject.toml
```

Unused scaffold folders (`auth/`, `policy/`, nested duplicates) were removed.

## Setup

```bash
pip install -e mcp-server

export SALESNEST_API_URL=http://localhost:8000
export SALESNEST_WORKPLACE_SERVICE_TOKEN=<same as backend>

salesnest-mcp
```

## Tools → backend

| MCP tool | Backend route |
|----------|----------------|
| `workplace_get_context_pack` | `GET /api/internal/workplace/context-pack` |
| `workplace_get_org_context` | `GET /api/internal/workplace/org-context` |
| `workplace_list_intelligence_runs` | `GET /api/internal/workplace-intelligence/runs` |
| `workplace_list_events` | `GET /api/internal/workplace/events` |

No business logic in this repo — only HTTP + MCP wiring.

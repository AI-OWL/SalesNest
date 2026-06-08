# mcp-data-services

Stdio MCP servers exposing workspace tools to LLMs (Google Drive first).

## Run

```bash
cd apps/api && source venv/bin/activate
pip install -r ../mcp-data-services/requirements.txt
cd ../mcp-data-services
MCP_GOOGLE_ACCESS_TOKEN=... python -m salesnest_mcp --server google_drive
```

Imports connector code from `apps/api/app/workspace/` via `salesnest_mcp.api_bootstrap`.

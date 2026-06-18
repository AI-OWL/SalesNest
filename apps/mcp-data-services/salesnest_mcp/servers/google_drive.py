"""
MCP server for Google Drive — wraps ``app.workspace`` GoogleDriveConnector.

Tools exposed to LLMs:
  - google_drive_list_files
  - google_drive_search

Token resolution (in order):
  1. MCP_ORGANIZATION_ID — load + refresh from workspace_connections vault
  2. MCP_GOOGLE_ACCESS_TOKEN — local dev fallback
"""

import os
from typing import Any, Dict, List, Optional
from uuid import UUID

from salesnest_mcp.api_bootstrap import ensure_api_on_path

ensure_api_on_path()

from app.workspace.connectors.google.drive import GoogleDriveConnector  # noqa: E402
from app.workspace.contracts import ConnectorCredentials  # noqa: E402

SERVER_INFO = {
    "name": "mcp-google-drive",
    "version": "0.2.0",
}

TOOLS = [
    {
        "name": "google_drive_list_files",
        "description": "List recently modified files in the connected Google Drive.",
        "inputSchema": {
            "type": "object",
            "properties": {"limit": {"type": "integer", "default": 20}},
        },
    },
    {
        "name": "google_drive_search",
        "description": "Search Google Drive files by query string.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "query": {"type": "string"},
                "limit": {"type": "integer", "default": 20},
            },
            "required": ["query"],
        },
    },
]


async def _credentials_from_vault() -> Optional[ConnectorCredentials]:
    org_raw = os.environ.get("MCP_ORGANIZATION_ID", "").strip()
    if not org_raw:
        return None
    from app.services.mcp_token_resolver import McpTokenResolver  # noqa: E402

    return await McpTokenResolver().resolve_google_drive(UUID(org_raw))


def _credentials_from_env() -> ConnectorCredentials:
    token = os.environ.get("MCP_GOOGLE_ACCESS_TOKEN", "")
    if not token:
        raise RuntimeError(
            "Set MCP_ORGANIZATION_ID (production) or MCP_GOOGLE_ACCESS_TOKEN (dev)"
        )
    return ConnectorCredentials(access_token=token)


def _connector() -> GoogleDriveConnector:
    return GoogleDriveConnector(
        os.environ.get("GOOGLE_CLIENT_ID", ""),
        os.environ.get("GOOGLE_CLIENT_SECRET", ""),
    )


async def _resolve_credentials() -> ConnectorCredentials:
    creds = await _credentials_from_vault()
    if creds:
        return creds
    return _credentials_from_env()


async def call_tool(name: str, arguments: Dict[str, Any]) -> List[Dict[str, Any]]:
    conn = _connector()
    creds = await conn.ensure_fresh_credentials(await _resolve_credentials())
    if name == "google_drive_list_files":
        limit = int(arguments.get("limit", 20))
        return await conn.list_resources(creds, limit=limit)
    if name == "google_drive_search":
        query = str(arguments.get("query", ""))
        limit = int(arguments.get("limit", 20))
        return await conn.search(creds, query, limit=limit)
    raise ValueError(f"Unknown tool: {name}")

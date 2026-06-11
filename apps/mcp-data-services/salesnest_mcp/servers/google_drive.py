"""
MCP server for Google Drive — wraps ``app.workspace`` GoogleDriveConnector.

Tools exposed to LLMs:
  - google_drive_list_files
  - google_drive_search

For local dev, set MCP_GOOGLE_ACCESS_TOKEN in the environment.
"""

import os
from typing import Any, Dict, List

from salesnest_mcp.api_bootstrap import ensure_api_on_path

ensure_api_on_path()

from app.workspace.connectors.google.drive import GoogleDriveConnector  # noqa: E402
from app.workspace.contracts import ConnectorCredentials  # noqa: E402

SERVER_INFO = {
    "name": "mcp-google-drive",
    "version": "0.1.0",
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


def _credentials_from_env() -> ConnectorCredentials:
    token = os.environ.get("MCP_GOOGLE_ACCESS_TOKEN", "")
    if not token:
        raise RuntimeError("Set MCP_GOOGLE_ACCESS_TOKEN for MCP Google Drive server")
    return ConnectorCredentials(access_token=token)


def _connector() -> GoogleDriveConnector:
    return GoogleDriveConnector(
        os.environ.get("GOOGLE_CLIENT_ID", ""),
        os.environ.get("GOOGLE_CLIENT_SECRET", ""),
    )


async def call_tool(name: str, arguments: Dict[str, Any]) -> List[Dict[str, Any]]:
    conn = _connector()
    creds = await conn.ensure_fresh_credentials(_credentials_from_env())
    if name == "google_drive_list_files":
        limit = int(arguments.get("limit", 20))
        return await conn.list_resources(creds, limit=limit)
    if name == "google_drive_search":
        query = str(arguments.get("query", ""))
        limit = int(arguments.get("limit", 20))
        return await conn.search(creds, query, limit=limit)
    raise ValueError(f"Unknown tool: {name}")

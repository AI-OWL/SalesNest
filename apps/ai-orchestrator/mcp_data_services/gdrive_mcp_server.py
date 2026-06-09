"""
Google Drive MCP server adapter — exposes tools like ``read_file_content``.

Wraps the standalone server in ``apps/mcp-data-services/salesnest_mcp/servers/google_drive.py``.
"""

from __future__ import annotations

from typing import Any

from app.workspace.connectors.google.drive import GoogleDriveConnector
from app.workspace.contracts import ConnectorCredentials


def list_drive_tools() -> list[dict[str, Any]]:
    """Return MCP tool definitions for Google Drive."""
    return [
        {
            "name": "google_drive_list_files",
            "description": "List recently modified files in the connected Google Drive.",
        },
        {
            "name": "google_drive_search",
            "description": "Search Google Drive files by query string.",
        },
    ]


def build_drive_connector(access_token: str) -> GoogleDriveConnector:
    """Instantiate a connector for in-process tool calls (no stdio)."""
    creds = ConnectorCredentials(access_token=access_token)
    return GoogleDriveConnector(credentials=creds)

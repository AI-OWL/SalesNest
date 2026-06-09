"""
Slack MCP server adapter — exposes tools like ``get_thread_history`` (planned).

Placeholder until the Slack connector package is implemented.
"""

from __future__ import annotations

from typing import Any


def list_slack_tools() -> list[dict[str, Any]]:
    """Return MCP tool definitions for Slack (stub)."""
    return [
        {
            "name": "slack_get_thread_history",
            "description": "Fetch messages from a Slack thread for context ingestion.",
        },
    ]

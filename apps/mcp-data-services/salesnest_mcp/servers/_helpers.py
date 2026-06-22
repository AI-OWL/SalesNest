"""Shared helpers for workspace MCP servers (one server per integration app)."""

from __future__ import annotations

import os
from typing import Any, Callable, Dict, List, Optional
from uuid import UUID

from salesnest_mcp.api_bootstrap import ensure_api_on_path

ensure_api_on_path()

from app.workspace.connectors.env import ConnectorEnv  # noqa: E402
from app.workspace.connectors.registry import get_connector  # noqa: E402
from app.workspace.contracts import ConnectorCredentials  # noqa: E402


async def credentials_from_vault(provider: str) -> Optional[ConnectorCredentials]:
    org_raw = os.environ.get("MCP_ORGANIZATION_ID", "").strip()
    if not org_raw:
        return None
    from app.services.mcp_token_resolver import McpTokenResolver  # noqa: E402

    return await McpTokenResolver().resolve_for_org(UUID(org_raw), provider)


def credentials_from_env() -> ConnectorCredentials:
    token = os.environ.get("MCP_ACCESS_TOKEN", "") or os.environ.get("MCP_GOOGLE_ACCESS_TOKEN", "")
    if not token:
        raise RuntimeError(
            "Set MCP_ORGANIZATION_ID (production) or MCP_ACCESS_TOKEN (dev)"
        )
    return ConnectorCredentials(access_token=token)


def connector_for(provider: str):
    return get_connector(provider, env=ConnectorEnv.from_settings())


async def resolve_credentials(provider: str) -> ConnectorCredentials:
    creds = await credentials_from_vault(provider)
    if creds:
        return creds
    return credentials_from_env()


def make_server_info(provider: str, display: str) -> Dict[str, str]:
    return {"name": f"mcp-{provider.replace('_', '-')}", "version": "0.1.0", "display": display}


def make_list_tool(provider: str, display: str) -> List[Dict[str, Any]]:
    tool_name = f"{provider}_list_resources"
    return [
        {
            "name": tool_name,
            "description": f"List recent resources from connected {display}.",
            "inputSchema": {
                "type": "object",
                "properties": {"limit": {"type": "integer", "default": 20}},
            },
        }
    ]


async def call_list_tool(provider: str, name: str, arguments: Dict[str, Any]) -> List[Dict[str, Any]]:
    conn = connector_for(provider)
    if not conn:
        raise ValueError(f"Unknown provider: {provider}")
    creds = await conn.ensure_fresh_credentials(await resolve_credentials(provider))
    tool_name = f"{provider}_list_resources"
    if name == tool_name:
        limit = int(arguments.get("limit", 20))
        return await conn.list_resources(creds, limit=limit)
    raise ValueError(f"Unknown tool: {name}")

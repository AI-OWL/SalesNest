"""LangGraph node: prepare MCP context with org-scoped access token."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def prepare_mcp_context(state: dict[str, Any]) -> dict[str, Any]:
    if state.get("auth_status") == "failed":
        return state

    org_id = state.get("organization_id")
    provider = state.get("provider")
    if not org_id or not provider:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["missing organization_id or provider"],
        }

    from app.services.mcp_token_resolver import McpTokenResolver

    resolver = McpTokenResolver()
    credentials = None
    if provider == "google_drive":
        credentials = await resolver.resolve_google_drive(UUID(str(org_id)))

    if not credentials or not credentials.access_token:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["MCP token resolution failed"],
        }

    mcp_server_id = state.get("mcp_server_id") or f"mcp-{provider}"
    logger.info(
        "prepare_mcp_context org=%s provider=%s server=%s",
        org_id,
        provider,
        mcp_server_id,
    )
    return {
        **state,
        "auth_status": "ready",
        "mcp_server_id": mcp_server_id,
        "mcp_token_ready": True,
        # Token is forwarded to MCP at invocation time — never stored in graph state logs.
        "access_token_hint": f"{credentials.access_token[:8]}…",
    }

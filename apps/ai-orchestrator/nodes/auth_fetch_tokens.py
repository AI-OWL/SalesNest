"""LangGraph node: fetch encrypted tokens from the workspace vault."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def fetch_tokens(state: dict[str, Any]) -> dict[str, Any]:
    org_id = state.get("organization_id")
    provider = state.get("provider")
    if not org_id or not provider:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["missing organization_id or provider"],
        }

    from app.features.workspace.data import WorkspaceData
    from app.services.workspace_token_vault import WorkspaceTokenVault

    data = WorkspaceData()
    row = data.get_connection_row(UUID(str(org_id)), str(provider))
    if not row or row.status != "connected":
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["connection not found or disconnected"],
        }

    vault = WorkspaceTokenVault(data)
    try:
        credentials = await vault.load_fresh_credentials(row)
    except Exception as exc:
        logger.exception("fetch_tokens failed org=%s provider=%s", org_id, provider)
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + [str(exc)],
        }

    return {
        **state,
        "connection_id": str(row.id),
        "credentials_loaded": True,
        "token_expires_at": credentials.expires_at.isoformat() if credentials.expires_at else None,
        "has_refresh_token": bool(credentials.refresh_token),
    }

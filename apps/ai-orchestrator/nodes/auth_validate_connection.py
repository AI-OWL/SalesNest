"""LangGraph node: validate workspace connection after token refresh."""

from __future__ import annotations

import logging
from typing import Any
from uuid import UUID

logger = logging.getLogger(__name__)


async def validate_connection(state: dict[str, Any]) -> dict[str, Any]:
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

    from app.config import settings
    from app.features.workspace.data import WorkspaceData
    from app.services.workspace_token_vault import WorkspaceTokenVault
    from app.workspace.connectors.registry import get_connector

    data = WorkspaceData()
    row = data.get_connection_row(UUID(str(org_id)), str(provider))
    if not row:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["connection row missing"],
        }

    vault = WorkspaceTokenVault(data)
    credentials = await vault.load_fresh_credentials(row)
    connector = get_connector(
        str(provider),
        google_client_id=settings.GOOGLE_CLIENT_ID,
        google_client_secret=settings.GOOGLE_CLIENT_SECRET,
    )
    if not connector:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + [f"no connector for {provider}"],
        }

    valid = await connector.validate_credentials(credentials)
    if not valid:
        return {
            **state,
            "auth_status": "failed",
            "errors": (state.get("errors") or []) + ["credential validation failed"],
        }

    logger.info("validate_connection ok org=%s provider=%s", org_id, provider)
    return {**state, "auth_status": "validated", "connection_valid": True}

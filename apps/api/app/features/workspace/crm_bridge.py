"""
Bridge CRM connections into the workspace ingestion pipeline.

Keeps existing CRM tables/API working while mirroring credentials into
workspace_connections for structuring, LangGraph analysis, and MCP access.
"""

from __future__ import annotations

import logging
from uuid import UUID

from app.features.crm.providers.base import CRMCredentials
from app.workspace.connectors.crm._credentials import crm_to_connector

logger = logging.getLogger(__name__)

_CRM_PROVIDERS = frozenset({"hubspot", "salesforce", "followupboss"})


async def mirror_crm_to_workspace_pipeline(
    *,
    organization_id: UUID,
    provider: str,
    credentials: CRMCredentials,
) -> None:
    if provider not in _CRM_PROVIDERS:
        return

    from app.features.workspace.engine import WorkspaceEngine

    engine = WorkspaceEngine()
    connector_creds = crm_to_connector(credentials, provider=provider)
    connection = await engine.data.upsert_credentials(
        organization_id,
        provider,
        connector_creds,
        sync_mode="hybrid",
        mcp_server_id=f"mcp-{provider}",
        connection_kind="crm",
    )

    try:
        await engine.auth_orchestrator.run_post_connect(
            organization_id=organization_id,
            provider=provider,
            connection_id=connection.id,
            mcp_server_id=connection.mcp_server_id,
        )
    except Exception:
        logger.exception("Workspace auth orchestration failed for CRM bridge provider=%s", provider)

    row = engine.data.get_connection_row(organization_id, provider)
    if row:
        try:
            await engine.ingestion.run_pull_sync(row, trigger="crm_bridge")
        except Exception:
            logger.exception("Workspace ingestion bridge failed provider=%s", provider)

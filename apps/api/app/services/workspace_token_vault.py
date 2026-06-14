"""
Workspace token vault — load, refresh, and persist OAuth credentials.

Maintains a durable session so users do not re-authenticate on every API call.
Refresh happens proactively before access-token expiry (default 5 minutes buffer).
"""

from __future__ import annotations

import logging
from typing import Optional
from uuid import UUID

from app.config import settings
from app.features.workspace.data import WorkspaceData
from app.models import WorkspaceConnection
from app.workspace.connectors.registry import get_connector
from app.workspace.contracts import ConnectorCredentials

logger = logging.getLogger(__name__)


class WorkspaceTokenVault:
    def __init__(self, data: Optional[WorkspaceData] = None):
        self.data = data or WorkspaceData()

    def _connector_for(self, provider: str):
        return get_connector(
            provider,
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
        )

    async def load_fresh_credentials(
        self,
        connection: WorkspaceConnection,
        *,
        buffer_seconds: Optional[int] = None,
    ) -> ConnectorCredentials:
        """Load credentials from vault; refresh and persist when near expiry."""
        buffer = (
            buffer_seconds
            if buffer_seconds is not None
            else settings.WORKSPACE_TOKEN_REFRESH_BUFFER_SECONDS
        )
        credentials = self.data.load_credentials(connection)
        if not credentials:
            raise ValueError("Missing credentials for workspace connection")

        connector = self._connector_for(connection.provider)
        if not connector:
            raise ValueError(f"No connector for provider: {connection.provider}")

        if credentials.is_expired(buffer) and credentials.refresh_token:
            logger.info(
                "Refreshing workspace token org=%s provider=%s",
                connection.organization_id,
                connection.provider,
            )
            refreshed = await connector.refresh_credentials(credentials)
            await self.data.upsert_credentials(
                connection.organization_id,
                connection.provider,
                refreshed,
                sync_mode=connection.sync_mode or "hybrid",
                mcp_server_id=connection.mcp_server_id,
            )
            return refreshed

        return credentials

    async def resolve_for_org(
        self,
        organization_id: UUID,
        provider: str,
    ) -> Optional[ConnectorCredentials]:
        row = self.data.get_connection_row(organization_id, provider)
        if not row or row.status != "connected":
            return None
        return await self.load_fresh_credentials(row)

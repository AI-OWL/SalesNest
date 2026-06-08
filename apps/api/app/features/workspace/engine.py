import logging
import secrets
from datetime import datetime
from typing import Dict, List, Optional
from uuid import UUID

from app.workspace.connectors.registry import get_connector

from app.config import settings

from .data import WorkspaceData
from .dto import (
    OAuthURLResponse,
    WorkspaceConnectionResponse,
    WorkspaceProviderInfo,
    WorkspaceProvidersResponse,
)
from .ingestion_service import WorkspaceIngestionService

logger = logging.getLogger(__name__)

WORKSPACE_PROVIDERS: List[WorkspaceProviderInfo] = [
    WorkspaceProviderInfo(
        id="google_drive",
        name="Google Drive",
        description="Sync files and activity from Google Drive for coaching context.",
        sync_modes=["pull", "webhook", "hybrid"],
        logo_url="/logos/google_drive.svg",
    ),
]


class WorkspaceEngine:
    def __init__(self):
        self.data = WorkspaceData()
        self.ingestion = WorkspaceIngestionService()
        self._oauth_states: Dict[str, Dict[str, str]] = {}

    async def list_providers(self) -> WorkspaceProvidersResponse:
        available = []
        for p in WORKSPACE_PROVIDERS:
            conn = get_connector(
                p.id,
                google_client_id=settings.GOOGLE_CLIENT_ID,
                google_client_secret=settings.GOOGLE_CLIENT_SECRET,
            )
            if conn and getattr(conn, "is_configured", lambda: True)():
                available.append(p)
        return WorkspaceProvidersResponse(providers=available or WORKSPACE_PROVIDERS)

    async def list_connections(self, organization_id: UUID):
        from .dto import WorkspaceConnectionListResponse

        connections = await self.data.get_connections(organization_id)
        return WorkspaceConnectionListResponse(connections=connections)

    async def get_oauth_url(
        self, organization_id: UUID, provider_id: str, redirect_uri: str
    ) -> OAuthURLResponse:
        connector = get_connector(
            provider_id,
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
        )
        if not connector:
            raise ValueError(f"Unknown provider: {provider_id}")
        state = secrets.token_urlsafe(32)
        self._oauth_states[state] = {
            "organization_id": str(organization_id),
            "provider": provider_id,
            "created_at": datetime.utcnow().isoformat(),
        }
        url = connector.get_oauth_url(state, redirect_uri)
        return OAuthURLResponse(url=url, state=state)

    async def handle_oauth_callback(
        self,
        provider_id: str,
        code: str,
        state: str,
        redirect_uri: str,
    ) -> WorkspaceConnectionResponse:
        stored = self._oauth_states.pop(state, None)
        if not stored:
            raise ValueError("Invalid or expired OAuth state")
        organization_id = UUID(stored["organization_id"])
        if stored["provider"] != provider_id:
            raise ValueError("Provider mismatch")

        connector = get_connector(
            provider_id,
            google_client_id=settings.GOOGLE_CLIENT_ID,
            google_client_secret=settings.GOOGLE_CLIENT_SECRET,
        )
        if not connector:
            raise ValueError(f"Unknown provider: {provider_id}")

        credentials = await connector.exchange_code(code, redirect_uri)
        return await self.data.upsert_credentials(
            organization_id,
            provider_id,
            credentials,
            sync_mode="hybrid",
            mcp_server_id=f"mcp-{provider_id}",
        )

    async def disconnect(self, organization_id: UUID, provider: str) -> bool:
        return await self.data.disconnect(organization_id, provider)

    async def update_connection(
        self,
        organization_id: UUID,
        provider: str,
        *,
        watch_enabled: Optional[bool] = None,
        sync_mode: Optional[str] = None,
    ) -> Optional[WorkspaceConnectionResponse]:
        return await self.data.update_settings(
            organization_id, provider, watch_enabled=watch_enabled, sync_mode=sync_mode
        )

    async def trigger_sync(self, organization_id: UUID, provider: str) -> int:
        row = self.data.get_connection_row(organization_id, provider)
        if not row or row.status != "connected":
            raise ValueError("Connection not active")
        return await self.ingestion.run_pull_sync(row, trigger="manual")

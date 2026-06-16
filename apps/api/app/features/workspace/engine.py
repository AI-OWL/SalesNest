import logging
from typing import List, Optional
from uuid import UUID

from app.workspace.connectors.env import ConnectorEnv
from app.workspace.connectors.google.oauth import generate_pkce_pair
from app.workspace.connectors.registry import get_connector

from .auth_orchestrator import WorkspaceAuthOrchestrator
from .data import WorkspaceData
from .dto import (
    OAuthURLResponse,
    WorkspaceConnectionResponse,
    WorkspaceProviderInfo,
    WorkspaceProvidersResponse,
)
from .ingestion_service import WorkspaceIngestionService
from .oauth_state_store import WorkspaceOAuthStateStore
from .user_data import CRM_PROVIDERS, WorkspaceUserData

logger = logging.getLogger(__name__)

WORKSPACE_PROVIDERS: List[WorkspaceProviderInfo] = [
    WorkspaceProviderInfo(
        id="google_drive",
        name="Google Drive",
        description="Sync files and activity from Google Drive for coaching context.",
        sync_modes=["pull", "webhook", "hybrid"],
        logo_url="/logos/google_drive.svg",
    ),
    WorkspaceProviderInfo(
        id="google_gmail",
        name="Gmail",
        description="Pull email threads and customer language into coaching signals.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/gmail.svg",
    ),
    WorkspaceProviderInfo(
        id="google_calendar",
        name="Google Calendar",
        description="Sync meetings and calendar events for rep activity context.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/google_calendar.svg",
    ),
    WorkspaceProviderInfo(
        id="google_chat",
        name="Google Chat",
        description="Ingest chat spaces and messages for team knowledge.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/google_chat.svg",
    ),
    WorkspaceProviderInfo(
        id="slack",
        name="Slack",
        description="Watch channels for deal updates and team knowledge.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/slack.svg",
    ),
    WorkspaceProviderInfo(
        id="outlook",
        name="Outlook",
        description="Pull Outlook mail for customer communication context.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/outlook.svg",
    ),
    WorkspaceProviderInfo(
        id="microsoft_teams",
        name="Microsoft Teams",
        description="Sync Teams chats and channels for coaching context.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/microsoft_teams.svg",
    ),
    WorkspaceProviderInfo(
        id="hubspot",
        name="HubSpot",
        auth_type="oauth2",
        description="Pull contacts, deals, and pipeline intelligence into coaching context.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/hubspot.svg",
    ),
    WorkspaceProviderInfo(
        id="salesforce",
        name="Salesforce",
        auth_type="oauth2",
        description="Sync leads, opportunities, and pipeline data for rep coaching.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/salesforce.svg",
    ),
    WorkspaceProviderInfo(
        id="followupboss",
        name="Follow Up Boss",
        auth_type="api_key",
        description="Ingest people and activity from your Follow Up Boss CRM.",
        sync_modes=["pull", "hybrid"],
        logo_url="/logos/followupboss.svg",
    ),
]


class WorkspaceEngine:
    def __init__(self):
        self.data = WorkspaceData()
        self.user_data = WorkspaceUserData()
        self.ingestion = WorkspaceIngestionService()
        self.oauth_states = WorkspaceOAuthStateStore()
        self.auth_orchestrator = WorkspaceAuthOrchestrator()
        self._connector_env = ConnectorEnv.from_settings()

    async def list_providers(self, rep_view: bool = False) -> WorkspaceProvidersResponse:
        available = []
        for p in WORKSPACE_PROVIDERS:
            if rep_view and p.id in CRM_PROVIDERS:
                continue
            conn = get_connector(p.id, env=self._connector_env)
            if conn and getattr(conn, "is_configured", lambda: True)():
                available.append(p)
        if rep_view:
            fallback = [p for p in WORKSPACE_PROVIDERS if p.id not in CRM_PROVIDERS]
            return WorkspaceProvidersResponse(providers=available or fallback)
        return WorkspaceProvidersResponse(providers=available or WORKSPACE_PROVIDERS)

    def _use_user_connections(self, role: Optional[str], provider_id: str) -> bool:
        from app.features.auth.role_model import normalize_role

        return normalize_role(role) == "salesrep" and provider_id not in CRM_PROVIDERS

    async def list_connections(
        self,
        organization_id: UUID,
        *,
        profile_id: Optional[UUID] = None,
        role: Optional[str] = None,
    ):
        from app.features.auth.role_model import normalize_role

        from .dto import WorkspaceConnectionListResponse

        if profile_id and normalize_role(role) == "salesrep":
            connections = await self.user_data.get_connections(profile_id, organization_id)
            active = [c for c in connections if c.status in ("connected", "error")]
            return WorkspaceConnectionListResponse(connections=active)
        connections = await self.data.get_connections(organization_id)
        return WorkspaceConnectionListResponse(connections=connections)

    async def get_oauth_url(
        self, organization_id: UUID, provider_id: str, redirect_uri: str
    ) -> OAuthURLResponse:
        connector = get_connector(provider_id, env=self._connector_env)
        if not connector:
            raise ValueError(f"Unknown provider: {provider_id}")

        code_verifier, code_challenge = generate_pkce_pair()
        state = self.oauth_states.create(
            organization_id=organization_id,
            provider=provider_id,
            code_verifier=code_verifier,
            redirect_uri=redirect_uri,
        )
        url = connector.get_oauth_url(state, redirect_uri, code_challenge=code_challenge)
        return OAuthURLResponse(url=url, state=state)

    async def handle_oauth_callback(
        self,
        provider_id: str,
        code: str,
        state: str,
        redirect_uri: str,
        *,
        profile_id: Optional[UUID] = None,
        role: Optional[str] = None,
    ) -> WorkspaceConnectionResponse:
        stored = self.oauth_states.consume(state, provider_id)
        if not stored:
            raise ValueError("Invalid or expired OAuth state")
        if stored.redirect_uri != redirect_uri:
            raise ValueError("Redirect URI mismatch")

        organization_id = stored.organization_id
        connector = get_connector(provider_id, env=self._connector_env)
        if not connector:
            raise ValueError(f"Unknown provider: {provider_id}")

        credentials = await connector.exchange_code(
            code,
            redirect_uri,
            code_verifier=stored.code_verifier,
        )

        use_user = profile_id and self._use_user_connections(role, provider_id)
        if use_user:
            connection = await self.user_data.upsert_credentials(
                profile_id,
                organization_id,
                provider_id,
                credentials,
            )
            return connection

        connection = await self.data.upsert_credentials(
            organization_id,
            provider_id,
            credentials,
            sync_mode="hybrid",
            mcp_server_id=f"mcp-{provider_id}",
            connection_kind="crm" if provider_id in CRM_PROVIDERS else "workspace",
        )

        auth_result = await self.auth_orchestrator.run_post_connect(
            organization_id=organization_id,
            provider=provider_id,
            connection_id=connection.id,
            mcp_server_id=connection.mcp_server_id,
        )
        if auth_result.get("auth_status") == "failed":
            logger.error(
                "Post-connect auth orchestration failed org=%s provider=%s errors=%s",
                organization_id,
                provider_id,
                auth_result.get("errors"),
            )
            raise ValueError("Connection established but token validation failed")

        row = self.data.get_connection_row(organization_id, provider_id)
        if row:
            try:
                await self.ingestion.run_pull_sync(row, trigger="oauth_connect")
            except Exception:
                logger.exception(
                    "Initial ingestion after OAuth failed org=%s provider=%s",
                    organization_id,
                    provider_id,
                )

        return connection

    async def handle_api_key_connect(
        self,
        organization_id: UUID,
        provider_id: str,
        api_key: str,
    ) -> WorkspaceConnectionResponse:
        connector = get_connector(provider_id, env=self._connector_env)
        if not connector or not hasattr(connector, "connect_api_key"):
            raise ValueError(f"Provider {provider_id} does not support API key authentication")

        credentials = await connector.connect_api_key(api_key)
        connection = await self.data.upsert_credentials(
            organization_id,
            provider_id,
            credentials,
            sync_mode="hybrid",
            mcp_server_id=f"mcp-{provider_id}",
            connection_kind="crm",
        )

        auth_result = await self.auth_orchestrator.run_post_connect(
            organization_id=organization_id,
            provider=provider_id,
            connection_id=connection.id,
            mcp_server_id=connection.mcp_server_id,
        )
        if auth_result.get("auth_status") == "failed":
            raise ValueError("Connection established but credential validation failed")

        row = self.data.get_connection_row(organization_id, provider_id)
        if row:
            try:
                await self.ingestion.run_pull_sync(row, trigger="api_key_connect")
            except Exception:
                logger.exception(
                    "Initial ingestion after API key connect failed org=%s provider=%s",
                    organization_id,
                    provider_id,
                )
        return connection

    async def disconnect(
        self,
        organization_id: UUID,
        provider: str,
        *,
        profile_id: Optional[UUID] = None,
        role: Optional[str] = None,
    ) -> bool:
        if profile_id and self._use_user_connections(role, provider):
            return await self.user_data.disconnect(profile_id, organization_id, provider)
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

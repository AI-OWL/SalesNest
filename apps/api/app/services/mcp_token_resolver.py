"""Resolve org-scoped OAuth tokens for MCP tool servers."""

from __future__ import annotations

from typing import Optional
from uuid import UUID

from app.services.workspace_token_vault import WorkspaceTokenVault
from app.workspace.contracts import ConnectorCredentials

_SUPPORTED_PROVIDERS = (
    "google_drive",
    "google_gmail",
    "google_calendar",
    "google_chat",
    "slack",
    "outlook",
    "microsoft_teams",
    "hubspot",
    "salesforce",
    "followupboss",
)


class McpTokenResolver:
    def __init__(self, vault: Optional[WorkspaceTokenVault] = None):
        self.vault = vault or WorkspaceTokenVault()

    async def resolve_for_org(
        self,
        organization_id: UUID,
        provider: str,
    ) -> Optional[ConnectorCredentials]:
        if provider not in _SUPPORTED_PROVIDERS:
            return None
        return await self.vault.resolve_for_org(organization_id, provider)

    async def resolve_google_drive(self, organization_id: UUID) -> Optional[ConnectorCredentials]:
        return await self.resolve_for_org(organization_id, "google_drive")

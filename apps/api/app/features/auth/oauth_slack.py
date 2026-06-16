"""
Slack OAuth connect callback — workspace thread ingestion (planned).
"""

from uuid import UUID

from typing import Optional

from app.core.config import settings
from app.features.workspace.dto import (
    OAuthCallbackRequest,
    OAuthURLResponse,
    WorkspaceConnectionResponse,
)
from app.features.workspace.engine import WorkspaceEngine


async def get_slack_oauth_url(
    engine: WorkspaceEngine,
    org_id: str,
) -> OAuthURLResponse:
    """Build the Slack OAuth authorization URL for an organization."""
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/slack"
    return await engine.get_oauth_url(org_id, "slack", redirect_uri)


async def handle_slack_oauth_callback(
    engine: WorkspaceEngine,
    body: OAuthCallbackRequest,
    *,
    profile_id: Optional[UUID] = None,
    role: Optional[str] = None,
) -> WorkspaceConnectionResponse:
    """Exchange the authorization code and persist the Slack connection."""
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/slack"
    return await engine.handle_oauth_callback(
        "slack",
        body.code,
        body.state,
        redirect_uri,
        profile_id=profile_id,
        role=role,
    )

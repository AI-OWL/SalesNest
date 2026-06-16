"""
Google Workspace OAuth connect callback — Google Drive and future Gmail scopes.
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


async def get_google_drive_oauth_url(
    engine: WorkspaceEngine,
    org_id: UUID,
) -> OAuthURLResponse:
    """Build the Google Drive OAuth authorization URL for an organization."""
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/google_drive"
    return await engine.get_oauth_url(org_id, "google_drive", redirect_uri)


async def handle_google_drive_oauth_callback(
    engine: WorkspaceEngine,
    body: OAuthCallbackRequest,
    *,
    profile_id: Optional[UUID] = None,
    role: Optional[str] = None,
) -> WorkspaceConnectionResponse:
    """Exchange the authorization code and persist the Google Drive connection."""
    redirect_uri = f"{settings.FRONTEND_URL}/settings/integrations/callback/google_drive"
    return await engine.handle_oauth_callback(
        "google_drive",
        body.code,
        body.state,
        redirect_uri,
        profile_id=profile_id,
        role=role,
    )

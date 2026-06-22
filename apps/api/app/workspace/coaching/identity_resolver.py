"""Resolve Slack / Google Chat / Teams users to SalesNest profiles."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import Any, Dict, Optional
from uuid import UUID

import httpx

from app.database import get_db_session
from app.models import Profile
from app.workspace.connectors.google.oauth import google_get_json
from app.workspace.connectors.slack.oauth import slack_get_json
from app.workspace.contracts import ConnectorCredentials

logger = logging.getLogger(__name__)


class WorkspaceIdentityResolver:
    """Cache and resolve external chat user IDs to org profiles by email."""

    def __init__(self, organization_id: UUID):
        self.organization_id = organization_id

    def resolve_cached(
        self,
        provider: str,
        external_user_id: str,
    ) -> Optional[dict]:
        from app.models.workspace_coaching import WorkspaceIdentityLink

        with get_db_session() as db:
            row = (
                db.query(WorkspaceIdentityLink)
                .filter(
                    WorkspaceIdentityLink.organization_id == self.organization_id,
                    WorkspaceIdentityLink.provider == provider,
                    WorkspaceIdentityLink.external_user_id == external_user_id,
                )
                .first()
            )
            if not row:
                return None
            return {
                "profile_id": str(row.profile_id) if row.profile_id else None,
                "display_name": row.display_name,
                "email": row.email,
            }

    async def resolve(
        self,
        *,
        provider: str,
        external_user_id: str,
        credentials: Optional[ConnectorCredentials] = None,
        hint_email: Optional[str] = None,
        hint_name: Optional[str] = None,
    ) -> dict:
        cached = self.resolve_cached(provider, external_user_id)
        if cached and (cached.get("profile_id") or cached.get("email")):
            return cached

        email = hint_email
        display_name = hint_name

        if credentials and not email:
            try:
                if provider == "slack":
                    info = await slack_get_json(
                        credentials, "users.info", params={"user": external_user_id}
                    )
                    user = info.get("user") or {}
                    profile = user.get("profile") or {}
                    email = profile.get("email") or user.get("name")
                    display_name = (
                        profile.get("real_name") or user.get("real_name") or user.get("name")
                    )
                elif provider == "google_chat" and "@" in external_user_id:
                    email = external_user_id
                elif provider == "microsoft_teams" and credentials:
                    data = await self._teams_user(credentials, external_user_id)
                    email = data.get("mail") or data.get("userPrincipalName")
                    display_name = data.get("displayName")
            except Exception:
                logger.debug("identity lookup failed provider=%s id=%s", provider, external_user_id)

        profile_id = self._match_profile_by_email(email) if email else None
        self._upsert_link(
            provider=provider,
            external_user_id=external_user_id,
            profile_id=profile_id,
            display_name=display_name,
            email=email,
        )
        return {
            "profile_id": str(profile_id) if profile_id else None,
            "display_name": display_name,
            "email": email,
        }

    def _match_profile_by_email(self, email: Optional[str]) -> Optional[UUID]:
        if not email or "@" not in email:
            return None
        normalized = email.strip().lower()
        with get_db_session() as db:
            row = (
                db.query(Profile.id)
                .filter(
                    Profile.organization_id == self.organization_id,
                    Profile.email.ilike(normalized),
                )
                .first()
            )
            return row[0] if row else None

    def _upsert_link(
        self,
        *,
        provider: str,
        external_user_id: str,
        profile_id: Optional[UUID],
        display_name: Optional[str],
        email: Optional[str],
    ) -> None:
        from app.models.workspace_coaching import WorkspaceIdentityLink

        with get_db_session() as db:
            row = (
                db.query(WorkspaceIdentityLink)
                .filter(
                    WorkspaceIdentityLink.organization_id == self.organization_id,
                    WorkspaceIdentityLink.provider == provider,
                    WorkspaceIdentityLink.external_user_id == external_user_id,
                )
                .first()
            )
            now = datetime.utcnow()
            if row:
                row.profile_id = profile_id
                row.display_name = display_name
                row.email = email
                row.last_seen_at = now
                row.updated_at = now
            else:
                db.add(
                    WorkspaceIdentityLink(
                        organization_id=self.organization_id,
                        provider=provider,
                        external_user_id=external_user_id,
                        profile_id=profile_id,
                        display_name=display_name,
                        email=email,
                        last_seen_at=now,
                    )
                )

    async def _teams_user(self, credentials: ConnectorCredentials, user_id: str) -> dict:
        from app.workspace.connectors.microsoft.oauth import microsoft_get_json

        if user_id.startswith("/"):
            path = user_id
        else:
            path = f"/users/{user_id}"
        try:
            return await microsoft_get_json(credentials, path, provider="microsoft_teams")
        except Exception:
            return {}

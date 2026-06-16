"""DB-backed OAuth 2.1 PKCE state store — survives restarts and multi-instance deploys."""

from __future__ import annotations

import logging
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.models import WorkspaceOAuthState

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class OAuthStateRecord:
    organization_id: UUID
    provider: str
    code_verifier: str
    redirect_uri: str


class WorkspaceOAuthStateStore:
    def create(
        self,
        *,
        organization_id: UUID,
        provider: str,
        code_verifier: str,
        redirect_uri: str,
    ) -> str:
        state_token = secrets.token_urlsafe(32)
        expires_at = datetime.now(timezone.utc) + timedelta(
            seconds=settings.WORKSPACE_OAUTH_STATE_TTL_SECONDS
        )
        with get_db_session() as db:
            db.add(
                WorkspaceOAuthState(
                    state_token=state_token,
                    organization_id=organization_id,
                    provider=provider,
                    code_verifier=code_verifier,
                    redirect_uri=redirect_uri,
                    expires_at=expires_at,
                )
            )
        return state_token

    def consume(self, state_token: str, provider: str) -> Optional[OAuthStateRecord]:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceOAuthState)
                .filter(
                    WorkspaceOAuthState.state_token == state_token,
                    WorkspaceOAuthState.consumed_at.is_(None),
                )
                .first()
            )
            if not row:
                return None
            if row.provider != provider:
                logger.warning(
                    "OAuth state provider mismatch expected=%s got=%s", provider, row.provider
                )
                return None
            now = datetime.now(timezone.utc)
            if row.expires_at < now:
                logger.warning("OAuth state expired for provider=%s", provider)
                return None
            row.consumed_at = now
            return OAuthStateRecord(
                organization_id=row.organization_id,
                provider=row.provider,
                code_verifier=row.code_verifier,
                redirect_uri=row.redirect_uri,
            )

    def purge_expired(self) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(hours=24)
        with get_db_session() as db:
            deleted = (
                db.query(WorkspaceOAuthState)
                .filter(WorkspaceOAuthState.created_at < cutoff)
                .delete(synchronize_session=False)
            )
            return int(deleted or 0)

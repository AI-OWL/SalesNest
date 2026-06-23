"""DB-backed OAuth 2.1 PKCE state for rep-scoped call capture."""

from __future__ import annotations

import logging
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from typing import Optional
from uuid import UUID

from app.config import settings
from app.database import get_db_session
from app.models.call_capture import CallCaptureOAuthState

logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class CallCaptureOAuthStateRecord:
    organization_id: UUID
    profile_id: UUID
    provider: str
    code_verifier: str
    redirect_uri: str


class CallCaptureOAuthStateStore:
    def create(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        code_verifier: str,
        redirect_uri: str,
    ) -> str:
        state_token = secrets.token_urlsafe(32)
        ttl = getattr(settings, "CALL_CAPTURE_OAUTH_STATE_TTL_SECONDS", 600)
        expires_at = datetime.now(timezone.utc) + timedelta(seconds=ttl)
        with get_db_session() as db:
            db.add(
                CallCaptureOAuthState(
                    state_token=state_token,
                    organization_id=organization_id,
                    profile_id=profile_id,
                    provider=provider,
                    code_verifier=code_verifier,
                    redirect_uri=redirect_uri,
                    expires_at=expires_at,
                )
            )
        return state_token

    def consume(self, state_token: str, provider: str) -> Optional[CallCaptureOAuthStateRecord]:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureOAuthState)
                .filter(
                    CallCaptureOAuthState.state_token == state_token,
                    CallCaptureOAuthState.consumed_at.is_(None),
                )
                .first()
            )
            if not row:
                logger.warning(
                    "call capture OAuth state not found or already consumed provider=%s",
                    provider,
                )
                return None
            if row.provider != provider:
                logger.warning("call capture OAuth provider mismatch")
                return None
            now = datetime.now(timezone.utc)
            if row.expires_at < now:
                logger.warning(
                    "call capture OAuth state expired provider=%s expired_at=%s",
                    provider,
                    row.expires_at,
                )
                return None
            row.consumed_at = now
            return CallCaptureOAuthStateRecord(
                organization_id=row.organization_id,
                profile_id=row.profile_id,
                provider=row.provider,
                code_verifier=row.code_verifier,
                redirect_uri=row.redirect_uri,
            )

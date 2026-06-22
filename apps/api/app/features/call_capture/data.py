"""Call capture persistence — rep-scoped connections and captured calls."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import List, Optional, Tuple
from uuid import UUID

from app.database import get_db_session
from app.features.crm.encryption import decrypt_credentials, encrypt_credentials
from app.models.call_capture import CallCaptureConnection, CapturedCall
from app.workspace.contracts import ConnectorCredentials

from .dto import CallCaptureConnectionResponse, CapturedCallResponse

logger = logging.getLogger(__name__)


class CallCaptureData:
    def connection_to_response(self, row: CallCaptureConnection) -> CallCaptureConnectionResponse:
        return CallCaptureConnectionResponse(
            id=row.id,
            organization_id=row.organization_id,
            profile_id=row.profile_id,
            provider=row.provider,
            status=row.status,
            connection_kind=row.connection_kind,
            bot_status=row.bot_status,
            config=dict(row.config or {}),
            last_call_at=row.last_call_at,
            last_error=row.last_error,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    def list_connections(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
    ) -> List[CallCaptureConnectionResponse]:
        with get_db_session() as db:
            rows = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                )
                .all()
            )
            return [self.connection_to_response(r) for r in rows]

    def list_auto_join_google_meet_connections(self) -> List[CallCaptureConnection]:
        with get_db_session() as db:
            rows = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.provider == "google_meet",
                    CallCaptureConnection.status == "connected",
                )
                .all()
            )
            selected: List[CallCaptureConnection] = []
            for row in rows:
                if not bool((row.config or {}).get("auto_join_google_meet")):
                    continue
                db.expunge(row)
                selected.append(row)
            return selected

    def update_connection_config(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        config_patch: dict,
        allowed_statuses: Optional[Tuple[str, ...]] = None,
    ) -> Optional[CallCaptureConnectionResponse]:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return None
            if allowed_statuses is not None and row.status not in allowed_statuses:
                return None
            row.config = {**(row.config or {}), **config_patch}
            row.updated_at = datetime.utcnow()
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    def update_connection_credentials(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        credentials: ConnectorCredentials,
    ) -> None:
        encrypted = encrypt_credentials(credentials.model_dump(mode="json"))
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return
            row.credentials_encrypted = encrypted
            row.updated_at = datetime.utcnow()

    def set_connection_last_error(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        error: str,
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return
            row.last_error = error[:2000]
            row.updated_at = datetime.utcnow()

    def clear_connection_last_error(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return
            row.last_error = None
            row.updated_at = datetime.utcnow()

    def get_connection(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
    ) -> Optional[CallCaptureConnection]:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if row is not None:
                db.expunge(row)
            return row

    def load_connection_credentials(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
    ) -> Optional[ConnectorCredentials]:
        """Load OAuth credentials while the ORM row is still session-bound."""
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row or row.status != "connected" or not row.credentials_encrypted:
                return None
            try:
                raw = decrypt_credentials(row.credentials_encrypted)
                return ConnectorCredentials.model_validate(raw)
            except Exception:
                logger.exception("Failed to decrypt call capture credentials")
                return None

    def upsert_oauth_connection(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        credentials: ConnectorCredentials,
        connection_kind: str = "oauth",
    ) -> CallCaptureConnectionResponse:
        encrypted = encrypt_credentials(credentials.model_dump(mode="json"))
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if row:
                row.credentials_encrypted = encrypted
                row.status = "connected"
                row.bot_status = "ready"
                row.connection_kind = connection_kind
                row.last_error = None
                row.updated_at = datetime.utcnow()
            else:
                row = CallCaptureConnection(
                    organization_id=organization_id,
                    profile_id=profile_id,
                    provider=provider,
                    status="connected",
                    connection_kind=connection_kind,
                    bot_status="ready",
                    credentials_encrypted=encrypted,
                )
                db.add(row)
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    def upsert_provision_connection(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
        config: dict,
    ) -> CallCaptureConnectionResponse:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if row:
                row.status = "pending"
                row.connection_kind = "provision"
                row.bot_status = "inactive"
                row.config = {**(row.config or {}), **config}
                row.updated_at = datetime.utcnow()
            else:
                row = CallCaptureConnection(
                    organization_id=organization_id,
                    profile_id=profile_id,
                    provider=provider,
                    status="pending",
                    connection_kind="provision",
                    bot_status="inactive",
                    config=config,
                )
                db.add(row)
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    def disconnect(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        provider: str,
    ) -> bool:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return False
            row.status = "disconnected"
            row.bot_status = "inactive"
            row.credentials_encrypted = None
            row.updated_at = datetime.utcnow()
            return True

    def load_credentials(self, row: CallCaptureConnection) -> Optional[ConnectorCredentials]:
        if not row.credentials_encrypted:
            return None
        try:
            raw = decrypt_credentials(row.credentials_encrypted)
            return ConnectorCredentials.model_validate(raw)
        except Exception:
            logger.exception("Failed to decrypt call capture credentials")
            return None

    def find_twilio_connection_by_number(self, phone_e164: str) -> Optional[CallCaptureConnection]:
        """Match inbound Twilio To number → rep connection."""
        normalized = (phone_e164 or "").strip().replace(" ", "")
        if not normalized:
            return None
        with get_db_session() as db:
            rows = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.provider == "twilio_voice",
                    CallCaptureConnection.status.in_(("connected", "pending")),
                )
                .all()
            )
            for row in rows:
                cfg = row.config or {}
                stored = str(
                    cfg.get("twilio_phone_number") or cfg.get("phone_number") or ""
                ).strip()
                if stored and stored.replace(" ", "") == normalized:
                    db.expunge(row)
                    return row
            return None

    def activate_twilio_connection(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        twilio_phone_number: str,
    ) -> CallCaptureConnectionResponse:
        with get_db_session() as db:
            row = (
                db.query(CallCaptureConnection)
                .filter(
                    CallCaptureConnection.organization_id == organization_id,
                    CallCaptureConnection.profile_id == profile_id,
                    CallCaptureConnection.provider == "twilio_voice",
                )
                .first()
            )
            config = {
                "twilio_phone_number": twilio_phone_number.strip(),
                "provision_status": "active",
            }
            if row:
                row.status = "connected"
                row.connection_kind = "provision"
                row.bot_status = "ready"
                row.config = {**(row.config or {}), **config}
                row.updated_at = datetime.utcnow()
            else:
                row = CallCaptureConnection(
                    organization_id=organization_id,
                    profile_id=profile_id,
                    provider="twilio_voice",
                    status="connected",
                    connection_kind="provision",
                    bot_status="ready",
                    config=config,
                )
                db.add(row)
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    def list_calls(
        self,
        *,
        organization_id: UUID,
        profile_id: UUID,
        limit: int = 30,
    ) -> List[CapturedCallResponse]:
        with get_db_session() as db:
            rows = (
                db.query(CapturedCall)
                .filter(
                    CapturedCall.organization_id == organization_id,
                    CapturedCall.profile_id == profile_id,
                )
                .order_by(
                    CapturedCall.started_at.desc().nullslast(), CapturedCall.created_at.desc()
                )
                .limit(limit)
                .all()
            )
            return [
                CapturedCallResponse(
                    id=r.id,
                    provider=r.provider,
                    title=r.title,
                    status=r.status,
                    transcript_status=r.transcript_status,
                    analysis_status=r.analysis_status,
                    admin_review_status=r.admin_review_status,
                    started_at=r.started_at,
                    ended_at=r.ended_at,
                    duration_seconds=r.duration_seconds,
                    meeting_url=r.meeting_url,
                )
                for r in rows
            ]

"""Data layer for workplace ingestion."""

from __future__ import annotations

import json
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from sqlalchemy import and_, func, text

from app.database import get_db_session
from app.features.crm.encryption import decrypt_credentials, encrypt_credentials
from app.models import CompanyDnaDocumentChunk, WorkplaceConnection, WorkplaceEvent, WorkplaceIngestionJob


class WorkplaceData:
    async def list_connections(self, organization_id: UUID) -> List[WorkplaceConnection]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceConnection)
                .filter(WorkplaceConnection.organization_id == organization_id)
                .order_by(WorkplaceConnection.created_at.desc())
                .all()
            )

    async def get_connection(self, organization_id: UUID, provider: str) -> Optional[WorkplaceConnection]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.organization_id == organization_id,
                    WorkplaceConnection.provider == provider,
                )
                .first()
            )

    async def get_connection_by_id(self, connection_id: UUID, organization_id: UUID) -> Optional[WorkplaceConnection]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.id == connection_id,
                    WorkplaceConnection.organization_id == organization_id,
                )
                .first()
            )

    async def upsert_connection(
        self,
        *,
        organization_id: UUID,
        connected_by_id: UUID,
        provider: str,
        scopes: List[str],
        credentials_dict: Dict[str, Any],
    ) -> WorkplaceConnection:
        with get_db_session() as db:
            existing = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.organization_id == organization_id,
                    WorkplaceConnection.provider == provider,
                )
                .first()
            )
            encrypted = encrypt_credentials(credentials_dict)
            if existing:
                existing.status = "connected"
                existing.connected_by_id = connected_by_id
                existing.scopes = scopes or []
                existing.credentials_encrypted = encrypted
                existing.last_error = None
                db.flush()
                db.refresh(existing)
                return existing
            row = WorkplaceConnection(
                organization_id=organization_id,
                connected_by_id=connected_by_id,
                provider=provider,
                status="connected",
                scopes=scopes or [],
                credentials_encrypted=encrypted,
            )
            db.add(row)
            db.flush()
            db.refresh(row)
            return row

    async def update_connection_config(
        self,
        *,
        connection_id: UUID,
        organization_id: UUID,
        config_json: Dict[str, Any],
    ) -> Optional[WorkplaceConnection]:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.id == connection_id,
                    WorkplaceConnection.organization_id == organization_id,
                )
                .first()
            )
            if not row:
                return None
            row.config_json = config_json
            db.flush()
            db.refresh(row)
            return row

    async def disconnect_connection(self, *, organization_id: UUID, provider: str) -> bool:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.organization_id == organization_id,
                    WorkplaceConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return False
            row.status = "disconnected"
            row.credentials_encrypted = None
            row.last_error = None
            db.flush()
            return True

    async def get_decrypted_credentials(self, *, organization_id: UUID, provider: str) -> Optional[Dict[str, Any]]:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.organization_id == organization_id,
                    WorkplaceConnection.provider == provider,
                )
                .first()
            )
            if not row or not row.credentials_encrypted:
                return None
            encrypted = row.credentials_encrypted
        return decrypt_credentials(encrypted)

    async def update_connection_credentials(
        self,
        *,
        organization_id: UUID,
        provider: str,
        credentials_dict: Dict[str, Any],
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.organization_id == organization_id,
                    WorkplaceConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return
            row.credentials_encrypted = encrypt_credentials(credentials_dict)
            db.flush()

    async def save_oauth_state(self, *, state: str, payload: Dict[str, Any], ttl_minutes: int = 20) -> None:
        expires_at = datetime.now(timezone.utc) + timedelta(minutes=ttl_minutes)
        with get_db_session() as db:
            db.execute(text("DELETE FROM workplace_oauth_states WHERE expires_at < NOW()"))
            db.execute(
                text(
                    """
                    INSERT INTO workplace_oauth_states (state, payload, expires_at)
                    VALUES (:state, CAST(:payload AS jsonb), :expires_at)
                    ON CONFLICT (state) DO UPDATE
                    SET payload = EXCLUDED.payload, expires_at = EXCLUDED.expires_at
                    """
                ),
                {
                    "state": state,
                    "payload": json.dumps(payload),
                    "expires_at": expires_at,
                },
            )
            db.flush()

    async def pop_oauth_state(self, state: str) -> Optional[Dict[str, Any]]:
        with get_db_session() as db:
            row = db.execute(
                text(
                    """
                    DELETE FROM workplace_oauth_states
                    WHERE state = :state AND expires_at >= NOW()
                    RETURNING payload
                    """
                ),
                {"state": state},
            ).first()
            if not row:
                return None
            payload = row[0]
            if isinstance(payload, dict):
                return payload
            if isinstance(payload, str):
                return json.loads(payload)
            return dict(payload)

    async def create_ingestion_job(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        initiated_by_id: Optional[UUID],
        mode: str,
        window_start: Optional[datetime],
        window_end: Optional[datetime],
    ) -> WorkplaceIngestionJob:
        with get_db_session() as db:
            row = WorkplaceIngestionJob(
                organization_id=organization_id,
                connection_id=connection_id,
                initiated_by_id=initiated_by_id,
                status="queued",
                mode=mode,
                window_start=window_start,
                window_end=window_end,
            )
            db.add(row)
            db.flush()
            db.refresh(row)
            return row

    async def get_ingestion_job(self, *, job_id: UUID, organization_id: UUID) -> Optional[WorkplaceIngestionJob]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceIngestionJob)
                .filter(
                    WorkplaceIngestionJob.id == job_id,
                    WorkplaceIngestionJob.organization_id == organization_id,
                )
                .first()
            )

    async def set_connection_sync_state(
        self,
        *,
        connection_id: UUID,
        organization_id: UUID,
        last_sync_at: Optional[datetime] = None,
        last_error: Optional[str] = None,
        cursor_json: Optional[Dict[str, Any]] = None,
    ) -> None:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceConnection)
                .filter(
                    WorkplaceConnection.id == connection_id,
                    WorkplaceConnection.organization_id == organization_id,
                )
                .first()
            )
            if not row:
                return
            if last_sync_at is not None:
                row.last_sync_at = last_sync_at
            row.last_error = last_error
            if cursor_json is not None:
                row.cursor_json = cursor_json
            db.flush()

    async def sync_ingestion_sqs_attempt(self, *, job_id: UUID, sqs_receive_count: int) -> int:
        """
        Align retries_count with SQS redelivery (receive_count 1 => retries 0).
        Called at the start of each worker delivery.
        """
        retries = max(0, sqs_receive_count - 1)
        with get_db_session() as db:
            row = db.query(WorkplaceIngestionJob).filter(WorkplaceIngestionJob.id == job_id).first()
            if not row:
                return retries
            row.retries_count = retries
            db.flush()
        return retries

    async def set_ingestion_job_state(
        self,
        *,
        job_id: UUID,
        status: str,
        events_created: Optional[int] = None,
        events_updated: Optional[int] = None,
        retries_count: Optional[int] = None,
        error_detail: Optional[str] = None,
        intelligence_job_enqueued: Optional[bool] = None,
    ) -> None:
        with get_db_session() as db:
            row = db.query(WorkplaceIngestionJob).filter(WorkplaceIngestionJob.id == job_id).first()
            if not row:
                return
            row.status = status
            if events_created is not None:
                row.events_created = events_created
            if events_updated is not None:
                row.events_updated = events_updated
            if retries_count is not None:
                row.retries_count = retries_count
            row.error_detail = error_detail
            if intelligence_job_enqueued is not None:
                row.intelligence_job_enqueued = intelligence_job_enqueued
            row.updated_at = datetime.utcnow()
            db.flush()

    async def upsert_event(
        self,
        *,
        organization_id: UUID,
        connection_id: UUID,
        event: Dict[str, Any],
    ) -> Tuple[WorkplaceEvent, bool]:
        with get_db_session() as db:
            row = (
                db.query(WorkplaceEvent)
                .filter(
                    and_(
                        WorkplaceEvent.connection_id == connection_id,
                        WorkplaceEvent.external_id == event["external_id"],
                    )
                )
                .first()
            )
            if row:
                row.thread_id = event.get("thread_id")
                row.channel_id = event.get("channel_id")
                row.channel_name = event.get("channel_name")
                row.author_external_id = event.get("author_external_id")
                row.author_email = event.get("author_email")
                row.author_display_name = event.get("author_display_name")
                row.event_type = event.get("event_type") or "message"
                row.occurred_at = event["occurred_at"]
                row.body_redacted = event.get("body_redacted")
                row.metadata_json = event.get("metadata_json") or {}
                row.ingested_at = datetime.utcnow()
                db.flush()
                db.refresh(row)
                return row, False

            row = WorkplaceEvent(
                organization_id=organization_id,
                connection_id=connection_id,
                provider=event.get("provider") or "slack",
                external_id=event["external_id"],
                thread_id=event.get("thread_id"),
                channel_id=event.get("channel_id"),
                channel_name=event.get("channel_name"),
                author_external_id=event.get("author_external_id"),
                author_email=event.get("author_email"),
                author_display_name=event.get("author_display_name"),
                event_type=event.get("event_type") or "message",
                occurred_at=event["occurred_at"],
                body_redacted=event.get("body_redacted"),
                metadata_json=event.get("metadata_json") or {},
            )
            db.add(row)
            db.flush()
            db.refresh(row)
            return row, True

    async def list_events(
        self,
        *,
        organization_id: UUID,
        window_start: Optional[datetime],
        window_end: Optional[datetime],
        channel_id: Optional[str],
        search: Optional[str] = None,
        offset: int,
        limit: int,
    ) -> Tuple[List[WorkplaceEvent], int]:
        with get_db_session() as db:
            q = db.query(WorkplaceEvent).filter(WorkplaceEvent.organization_id == organization_id)
            if window_start is not None:
                q = q.filter(WorkplaceEvent.occurred_at >= window_start)
            if window_end is not None:
                q = q.filter(WorkplaceEvent.occurred_at <= window_end)
            if channel_id:
                q = q.filter(WorkplaceEvent.channel_id == channel_id)
            if search and search.strip():
                term = f"%{search.strip()[:200]}%"
                q = q.filter(WorkplaceEvent.body_redacted.ilike(term))
            total = q.with_entities(func.count(WorkplaceEvent.id)).scalar() or 0
            rows = (
                q.order_by(WorkplaceEvent.occurred_at.desc())
                .offset(max(0, offset))
                .limit(max(1, min(limit, 500)))
                .all()
            )
            return rows, int(total)

    async def list_thread_events(
        self, *, organization_id: UUID, thread_id: str, limit: int = 500
    ) -> List[WorkplaceEvent]:
        with get_db_session() as db:
            return (
                db.query(WorkplaceEvent)
                .filter(
                    WorkplaceEvent.organization_id == organization_id,
                    WorkplaceEvent.thread_id == thread_id,
                )
                .order_by(WorkplaceEvent.occurred_at.asc())
                .limit(max(1, min(limit, 1000)))
                .all()
            )

    async def list_document_chunks(
        self,
        *,
        organization_id: UUID,
        window_start: Optional[datetime],
        window_end: Optional[datetime],
        limit: int,
    ) -> List[CompanyDnaDocumentChunk]:
        """
        List redacted Company DNA document chunks for use inside the Workplace context-pack.

        These chunks are treated as evidence items and must be deterministic (ids are stable UUIDs).
        """
        with get_db_session() as db:
            q = db.query(CompanyDnaDocumentChunk).filter(
                CompanyDnaDocumentChunk.organization_id == organization_id
            )
            if window_start is not None:
                q = q.filter(CompanyDnaDocumentChunk.occurred_at >= window_start)
            if window_end is not None:
                q = q.filter(CompanyDnaDocumentChunk.occurred_at <= window_end)

            rows = (
                q.order_by(CompanyDnaDocumentChunk.occurred_at.desc())
                .limit(max(1, min(limit, 500)))
                .all()
            )
            return rows


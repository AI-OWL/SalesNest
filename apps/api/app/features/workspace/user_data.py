"""Per-rep workspace connection persistence."""

from __future__ import annotations

import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from app.database import get_db_session
from app.features.crm.encryption import encrypt_credentials
from app.models import WorkspaceUserConnection
from app.workspace.contracts import ConnectorCredentials

from .dto import WorkspaceConnectionResponse

logger = logging.getLogger(__name__)

CRM_PROVIDERS = frozenset({"hubspot", "salesforce", "followupboss"})


class WorkspaceUserData:
    def connection_to_response(self, row: WorkspaceUserConnection) -> WorkspaceConnectionResponse:
        return WorkspaceConnectionResponse(
            id=row.id,
            organization_id=row.organization_id,
            provider=row.provider,
            connection_kind="workspace",
            status=row.status,
            watch_enabled=False,
            sync_mode="pull",
            mcp_server_id=f"mcp-{row.provider}",
            last_sync_at=row.last_sync_at,
            last_sync_status=row.last_sync_status,
            last_sync_error=row.last_sync_error,
            created_at=row.created_at,
            updated_at=row.updated_at,
        )

    async def get_connections(
        self, profile_id: UUID, organization_id: UUID
    ) -> List[WorkspaceConnectionResponse]:
        try:
            with get_db_session() as db:
                rows = (
                    db.query(WorkspaceUserConnection)
                    .filter(
                        WorkspaceUserConnection.profile_id == profile_id,
                        WorkspaceUserConnection.organization_id == organization_id,
                    )
                    .all()
                )
                return [self.connection_to_response(r) for r in rows]
        except Exception as e:
            err = str(e).lower()
            if "workspace_user_connections" in err and "does not exist" in err:
                logger.warning(
                    "workspace_user_connections table missing — run migrations/workspace_user_connections.sql"
                )
                return []
            raise

    async def upsert_credentials(
        self,
        profile_id: UUID,
        organization_id: UUID,
        provider: str,
        credentials: ConnectorCredentials,
    ) -> WorkspaceConnectionResponse:
        creds_dict = credentials.model_dump(mode="json")
        encrypted = encrypt_credentials(creds_dict)

        with get_db_session() as db:
            row = (
                db.query(WorkspaceUserConnection)
                .filter(
                    WorkspaceUserConnection.profile_id == profile_id,
                    WorkspaceUserConnection.provider == provider,
                )
                .first()
            )
            if row:
                row.credentials_encrypted = encrypted
                row.status = "connected"
                row.last_sync_error = None
                row.last_sync_status = None
                row.updated_at = datetime.utcnow()
            else:
                row = WorkspaceUserConnection(
                    profile_id=profile_id,
                    organization_id=organization_id,
                    provider=provider,
                    status="connected",
                    credentials_encrypted=encrypted,
                )
                db.add(row)
            db.flush()
            db.refresh(row)
            return self.connection_to_response(row)

    async def disconnect(self, profile_id: UUID, organization_id: UUID, provider: str) -> bool:
        with get_db_session() as db:
            row = (
                db.query(WorkspaceUserConnection)
                .filter(
                    WorkspaceUserConnection.profile_id == profile_id,
                    WorkspaceUserConnection.organization_id == organization_id,
                    WorkspaceUserConnection.provider == provider,
                )
                .first()
            )
            if not row:
                return False
            row.status = "disconnected"
            row.credentials_encrypted = None
            row.last_sync_error = None
            row.last_sync_status = None
            row.updated_at = datetime.utcnow()
            return True

    def get_connected_providers(self, profile_id: UUID, organization_id: UUID) -> set[str]:
        with get_db_session() as db:
            rows = (
                db.query(WorkspaceUserConnection.provider)
                .filter(
                    WorkspaceUserConnection.profile_id == profile_id,
                    WorkspaceUserConnection.organization_id == organization_id,
                    WorkspaceUserConnection.status.in_(("connected", "error")),
                )
                .all()
            )
            return {r[0] for r in rows}

    def list_org_user_connections(self, organization_id: UUID) -> list[WorkspaceUserConnection]:
        with get_db_session() as db:
            rows = (
                db.query(WorkspaceUserConnection)
                .filter(WorkspaceUserConnection.organization_id == organization_id)
                .all()
            )
            for row in rows:
                db.expunge(row)
            return rows

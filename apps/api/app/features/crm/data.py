"""
CRM Data Layer

Database operations for CRM connections using SQLAlchemy.
"""

import logging
from datetime import datetime
from typing import List, Optional
from uuid import UUID

from app.database import get_db_session
from app.models import CRMConnection, Lead, Organization

from .dto import ConnectionStatus, CRMConnectionResponse, SyncStatus
from .encryption import decrypt_credentials, encrypt_credentials
from .providers.base import CRMCredentials

logger = logging.getLogger(__name__)


class CRMData:
    """Data access layer for CRM connections."""

    # =========================================================================
    # Connection CRUD
    # =========================================================================

    async def get_connection(
        self,
        organization_id: UUID,
        provider: str,
    ) -> Optional[CRMConnectionResponse]:
        """
        Get a CRM connection by organization and provider.

        Args:
            organization_id: Organization UUID
            provider: Provider ID (e.g., 'hubspot')

        Returns:
            CRMConnectionResponse or None if not found
        """
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )
            if connection:
                return self.connection_to_response(connection)
            return None

    async def get_connections(
        self,
        organization_id: UUID,
    ) -> List[CRMConnectionResponse]:
        """
        Get all CRM connections for an organization.

        Args:
            organization_id: Organization UUID

        Returns:
            List of CRMConnectionResponse DTOs
        """
        with get_db_session() as db:
            connections = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                )
                .all()
            )
            return [self.connection_to_response(c) for c in connections]

    async def create_connection(
        self,
        organization_id: UUID,
        provider: str,
        credentials: CRMCredentials,
    ) -> CRMConnectionResponse:
        """
        Create a new CRM connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID
            credentials: CRM credentials to store

        Returns:
            CRMConnectionResponse DTO
        """
        with get_db_session() as db:
            # Encrypt credentials
            creds_dict = credentials.model_dump()
            # Convert datetime to ISO string for JSON serialization
            if creds_dict.get("expires_at"):
                creds_dict["expires_at"] = creds_dict["expires_at"].isoformat()

            encrypted = encrypt_credentials(creds_dict)

            connection = CRMConnection(
                organization_id=organization_id,
                provider=provider,
                status="connected",
                credentials_encrypted=encrypted,
                field_mapping={"auto_sync_enabled": provider in ("hubspot", "salesforce")},
            )
            db.add(connection)
            db.flush()

            # Refresh to get all fields
            db.refresh(connection)

            # Convert to response DTO while still in session
            return self.connection_to_response(connection)

    async def update_connection(
        self,
        connection_id: UUID,
        **kwargs,
    ) -> Optional[CRMConnection]:
        """
        Update a CRM connection.

        Args:
            connection_id: Connection UUID
            **kwargs: Fields to update

        Returns:
            Updated CRMConnection or None
        """
        with get_db_session() as db:
            connection = db.query(CRMConnection).filter(CRMConnection.id == connection_id).first()

            if not connection:
                return None

            for key, value in kwargs.items():
                if hasattr(connection, key):
                    setattr(connection, key, value)

            db.flush()
            db.refresh(connection)
            return connection

    async def update_credentials(
        self,
        organization_id: UUID,
        provider: str,
        credentials: CRMCredentials,
    ) -> Optional[CRMConnectionResponse]:
        """
        Update credentials for an existing connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID
            credentials: New credentials

        Returns:
            CRMConnectionResponse DTO or None
        """
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )

            if not connection:
                return None

            # Encrypt credentials
            creds_dict = credentials.model_dump()
            if creds_dict.get("expires_at"):
                creds_dict["expires_at"] = creds_dict["expires_at"].isoformat()

            connection.credentials_encrypted = encrypt_credentials(creds_dict)
            connection.status = "connected"

            db.flush()
            db.refresh(connection)

            # Convert to response DTO while still in session
            return self.connection_to_response(connection)

    async def delete_connection(
        self,
        organization_id: UUID,
        provider: str,
    ) -> bool:
        """
        Delete a CRM connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID

        Returns:
            True if deleted, False if not found
        """
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )

            if not connection:
                return False

            db.delete(connection)
            return True

    # =========================================================================
    # Credential Operations
    # =========================================================================

    async def get_credentials(
        self,
        organization_id: UUID,
        provider: str,
    ) -> Optional[CRMCredentials]:
        """
        Get decrypted credentials for a connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID

        Returns:
            CRMCredentials or None
        """
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )

            if not connection or not connection.credentials_encrypted:
                return None

            # Get encrypted value while still in session
            encrypted = connection.credentials_encrypted

        # Decrypt outside session (no DB access needed)
        creds_dict = decrypt_credentials(encrypted)
        if not creds_dict:
            return None

        # Parse datetime if present
        if creds_dict.get("expires_at") and isinstance(creds_dict["expires_at"], str):
            creds_dict["expires_at"] = datetime.fromisoformat(creds_dict["expires_at"])

        return CRMCredentials(**creds_dict)

    # =========================================================================
    # Sync Status Operations
    # =========================================================================

    async def update_sync_status(
        self,
        organization_id: UUID,
        provider: str,
        status: str,
        sync_status: Optional[str] = None,
        leads_count: Optional[int] = None,
        error: Optional[str] = None,
    ) -> Optional[CRMConnection]:
        """
        Update sync status for a connection.

        Args:
            organization_id: Organization UUID
            provider: Provider ID
            status: Connection status ('syncing', 'connected', 'error')
            sync_status: Sync result status ('success', 'partial', 'failed')
            leads_count: Number of leads synced
            error: Error message if failed

        Returns:
            Updated CRMConnection or None
        """
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )

            if not connection:
                return None

            connection.status = status

            if sync_status:
                connection.last_sync_status = sync_status
                connection.last_sync_at = datetime.utcnow()

            if leads_count is not None:
                connection.last_sync_leads_count = leads_count

            if error:
                connection.last_sync_error = error
            elif sync_status == "success":
                connection.last_sync_error = None

            db.flush()
            db.refresh(connection)
            return connection

    async def update_deal_sync_metadata(
        self,
        organization_id: UUID,
        provider: str,
        *,
        status: str,
        sync_status: Optional[str] = None,
        deals_count: Optional[int] = None,
        objections_count: Optional[int] = None,
        error: Optional[str] = None,
    ) -> Optional[CRMConnection]:
        """Update connection after deal/objection sync (counts stored in field_mapping)."""
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )
            if not connection:
                return None

            connection.status = status
            connection.last_sync_leads_count = 0

            if sync_status:
                connection.last_sync_status = sync_status
                connection.last_sync_at = datetime.utcnow()

            mapping = dict(connection.field_mapping or {})
            if deals_count is not None:
                mapping["last_sync_deals_count"] = deals_count
            if objections_count is not None:
                mapping["last_sync_objections_count"] = objections_count
            connection.field_mapping = mapping

            if error:
                connection.last_sync_error = error
            elif sync_status == "success":
                connection.last_sync_error = None

            db.flush()
            db.refresh(connection)
            return connection

    # =========================================================================
    # Lead Operations
    # =========================================================================

    async def find_lead_by_source(
        self,
        user_id: UUID,
        source: str,
        source_id: str,
    ) -> Optional[UUID]:
        """
        Find an existing lead by source and source_id.

        Args:
            user_id: User UUID
            source: Lead source (e.g., 'hubspot')
            source_id: ID in the source system

        Returns:
            Lead UUID or None
        """
        with get_db_session() as db:
            lead = (
                db.query(Lead)
                .filter(
                    Lead.user_id == user_id,
                    Lead.source == source,
                    Lead.source_id == source_id,
                )
                .first()
            )
            return lead.id if lead else None

    async def create_lead(
        self,
        user_id: UUID,
        organization_id: Optional[UUID],
        lead_data: dict,
    ) -> UUID:
        """
        Create a new lead from CRM data.

        Args:
            user_id: User UUID
            organization_id: Organization UUID
            lead_data: Lead field values

        Returns:
            Created Lead UUID
        """
        with get_db_session() as db:
            lead = Lead(
                user_id=user_id,
                organization_id=organization_id,
                **lead_data,
            )
            db.add(lead)
            db.flush()
            db.refresh(lead)
            return lead.id

    async def update_lead(
        self,
        lead_id: UUID,
        lead_data: dict,
    ) -> bool:
        """
        Update an existing lead.

        Args:
            lead_id: Lead UUID
            lead_data: Field values to update

        Returns:
            True if updated, False if not found
        """
        with get_db_session() as db:
            lead = db.query(Lead).filter(Lead.id == lead_id).first()
            if not lead:
                return False

            for key, value in lead_data.items():
                if hasattr(lead, key) and value is not None:
                    setattr(lead, key, value)

            db.flush()
            return True

    # =========================================================================
    # Helpers
    # =========================================================================

    async def update_connection_settings(
        self,
        organization_id: UUID,
        provider: str,
        auto_sync_enabled: Optional[bool],
        sync_frequency: Optional[str],
        sync_timeline_days: Optional[int] = None,
    ) -> Optional[CRMConnectionResponse]:
        """Persist sync preferences in field_mapping JSON."""
        with get_db_session() as db:
            connection = (
                db.query(CRMConnection)
                .filter(
                    CRMConnection.organization_id == organization_id,
                    CRMConnection.provider == provider,
                )
                .first()
            )
            if not connection:
                return None

            mapping = dict(connection.field_mapping or {})
            if auto_sync_enabled is not None:
                mapping["auto_sync_enabled"] = auto_sync_enabled
            if sync_frequency is not None:
                mapping["sync_frequency"] = sync_frequency
            if sync_timeline_days is not None:
                mapping["sync_timeline_days"] = max(7, min(730, int(sync_timeline_days)))
            connection.field_mapping = mapping

            db.flush()
            db.refresh(connection)
            return self.connection_to_response(connection)

    def connection_to_response(
        self,
        connection: CRMConnection,
    ) -> CRMConnectionResponse:
        """
        Convert CRMConnection model to response DTO.

        Args:
            connection: CRMConnection model

        Returns:
            CRMConnectionResponse DTO
        """
        mapping = connection.field_mapping if isinstance(connection.field_mapping, dict) else {}
        return CRMConnectionResponse(
            id=str(connection.id),
            organization_id=str(connection.organization_id),
            provider=connection.provider,
            status=ConnectionStatus(connection.status),
            last_sync_at=connection.last_sync_at,
            last_sync_status=(
                SyncStatus(connection.last_sync_status) if connection.last_sync_status else None
            ),
            last_sync_leads_count=connection.last_sync_leads_count or 0,
            last_sync_deals_count=int(mapping.get("last_sync_deals_count") or 0),
            last_sync_objections_count=int(mapping.get("last_sync_objections_count") or 0),
            last_sync_error=connection.last_sync_error,
            auto_sync_enabled=bool(mapping.get("auto_sync_enabled", False)),
            sync_frequency=mapping.get("sync_frequency"),
            auto_sync_checked_at=mapping.get("auto_sync_checked_at"),
            sync_timeline_days=int(mapping.get("sync_timeline_days") or 90),
            created_at=connection.created_at,
            updated_at=connection.updated_at,
        )

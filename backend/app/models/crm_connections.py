"""
CRM Connection Model - Stores OAuth tokens and connection state for CRM integrations
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class CRMConnection(Base):
    """
    CRM integration connection per organization.

    Stores encrypted OAuth credentials or API keys for each CRM provider.
    One connection per provider per organization.
    """

    __tablename__ = "crm_connections"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )

    # Provider: 'hubspot', 'salesforce', 'followupboss'
    provider = Column(String(50), nullable=False)

    # Status: 'disconnected', 'connected', 'error', 'syncing'
    status = Column(String(20), nullable=False, default="disconnected")

    # Encrypted credentials (Fernet encrypted JSON, base64 encoded)
    # Structure varies by provider:
    # - HubSpot/Salesforce: { access_token, refresh_token, expires_at, instance_url? }
    # - Follow Up Boss: { api_key }
    credentials_encrypted = Column(Text, nullable=True)

    # Sync metadata
    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    last_sync_status = Column(
        String(20), nullable=True
    )  # 'success', 'partial', 'failed'
    last_sync_leads_count = Column(Integer, default=0)
    last_sync_error = Column(Text, nullable=True)

    # Custom field mapping configuration
    # Maps CRM field names to Lead model fields
    field_mapping = Column(JSONB, nullable=True, default=dict)

    # Timestamps
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    # Relationships
    organization = relationship("Organization", back_populates="crm_connections")

    def __repr__(self):
        return f"<CRMConnection {self.provider} for org {self.organization_id} ({self.status})>"

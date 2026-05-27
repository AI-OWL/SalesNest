"""
Workplace Connection Model - Stores OAuth credentials and sync settings.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class WorkplaceConnection(Base):
    __tablename__ = "workplace_connections"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    connected_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )

    # Provider values: slack, gmail, teams
    provider = Column(String(32), nullable=False, index=True)
    # connected, disconnected, error, token_expired
    status = Column(String(32), nullable=False, default="connected")

    credentials_encrypted = Column(Text, nullable=True)
    scopes = Column(JSONB, nullable=False, default=list)
    config_json = Column(JSONB, nullable=False, default=dict)
    cursor_json = Column(JSONB, nullable=False, default=dict)

    last_sync_at = Column(DateTime(timezone=True), nullable=True)
    last_error = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    organization = relationship("Organization", backref="workplace_connections")
    connected_by = relationship("Profile", foreign_keys=[connected_by_id])


"""
Workplace Event Model - Canonical event store for workplace messages.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, Index, String, Text, UniqueConstraint
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class WorkplaceEvent(Base):
    __tablename__ = "workplace_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    connection_id = Column(
        UUID(as_uuid=True),
        ForeignKey("workplace_connections.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )

    provider = Column(String(32), nullable=False, index=True)
    external_id = Column(String(255), nullable=False)
    thread_id = Column(String(255), nullable=True, index=True)
    channel_id = Column(String(255), nullable=True, index=True)
    channel_name = Column(String(255), nullable=True)

    author_external_id = Column(String(255), nullable=True)
    author_email = Column(String(255), nullable=True, index=True)
    author_display_name = Column(String(255), nullable=True)

    # message, thread_reply, reaction
    event_type = Column(String(32), nullable=False, default="message")
    occurred_at = Column(DateTime(timezone=True), nullable=False, index=True)

    body_text = Column(Text, nullable=True)
    body_redacted = Column(Text, nullable=True)
    metadata_json = Column(JSONB, nullable=False, default=dict)

    ingested_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    connection = relationship("WorkplaceConnection", backref="events")

    __table_args__ = (
        UniqueConstraint("connection_id", "external_id", name="uq_workplace_events_connection_external"),
        Index("idx_workplace_events_org_occurred", "organization_id", "occurred_at"),
        Index("idx_workplace_events_org_thread", "organization_id", "thread_id"),
        Index("idx_workplace_events_org_author_email", "organization_id", "author_email"),
    )


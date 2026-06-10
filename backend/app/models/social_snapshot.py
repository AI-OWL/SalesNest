"""Persisted social scrape snapshots."""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class SocialProfileSnapshot(Base):
    __tablename__ = "social_profile_snapshots"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    lead_id = Column(
        UUID(as_uuid=True),
        ForeignKey("leads.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    snapshot_json = Column(JSONB, nullable=False)
    scraped_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

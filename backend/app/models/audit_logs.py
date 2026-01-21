"""
Audit Log Model - Maps to audit_logs table

Stores administrative actions for security and compliance.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID

from . import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)

    actor_profile_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False, index=True
    )
    action = Column(String(255), nullable=False, index=True)

    target_profile_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=True, index=True
    )

    # NOTE: `metadata` is reserved by SQLAlchemy Declarative, so the Python attribute
    # must not be named `metadata`. We keep the DB column name as `metadata`.
    meta = Column("metadata", JSONB, nullable=False, default=dict)

    ip_address = Column(String(64), nullable=True)
    user_agent = Column(Text, nullable=True)

    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow, index=True
    )

"""
AuditLog Model — Tracks admin and role-changing actions.
"""

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, ForeignKey, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from . import Base


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    actor_id = Column(UUID(as_uuid=True), ForeignKey("profiles.id"), nullable=False)
    action = Column(
        String(100), nullable=False
    )  # e.g. "role_change", "user_deactivate"
    target_id = Column(UUID(as_uuid=True), nullable=True)
    details = Column(JSONB, nullable=True, default=dict)
    ip_address = Column(String(45), nullable=True)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=datetime.utcnow
    )

    actor = relationship("Profile", foreign_keys=[actor_id])

"""
TeamInvitation Model - Maps to team_invitations table
"""

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from . import Base


class TeamInvitation(Base):
    __tablename__ = "team_invitations"

    id = Column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    invited_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    accepted_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    email = Column(String(255), nullable=False)
    role = Column(String(20), nullable=False, default="rep")
    status = Column(String(20), nullable=False, default="pending")
    invite_token = Column(String(64), nullable=False, unique=True)
    invite_type = Column(String(20), nullable=False, default="email")
    hatch_required = Column(Boolean, nullable=False, default=False)
    created_at = Column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    accepted_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=False)

    # Relationships
    organization = relationship("Organization", back_populates="team_invitations")
    invited_by = relationship(
        "Profile", foreign_keys=[invited_by_id], back_populates="sent_invitations"
    )
    accepted_by = relationship(
        "Profile", foreign_keys=[accepted_by_id], back_populates="accepted_invitations"
    )

"""
RepPersonalSetup Model - Maps to rep_personal_setup table
"""

from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from . import Base


class RepPersonalSetup(Base):
    __tablename__ = "rep_personal_setup"

    id = Column(
        UUID(as_uuid=True), primary_key=True, server_default=func.gen_random_uuid()
    )
    profile_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    personal_goals = Column(JSONB, nullable=False, default=list)
    focus_areas = Column(JSONB, nullable=False, default=list)
    desired_outcomes = Column(JSONB, nullable=False, default=list)
    completed = Column(Boolean, nullable=False, default=False)
    created_at = Column(
        DateTime(timezone=True), nullable=False, server_default=func.now()
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        server_default=func.now(),
        onupdate=datetime.utcnow,
    )

    # Relationships
    profile = relationship("Profile", back_populates="personal_setup")
    organization = relationship("Organization", back_populates="rep_personal_setups")

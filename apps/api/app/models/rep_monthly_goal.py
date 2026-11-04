"""Self-reported monthly sales goals for sales reps."""

import uuid
from datetime import datetime
from decimal import Decimal

from sqlalchemy import Column, DateTime, ForeignKey, Integer, Numeric, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID

from . import Base


class RepMonthlyGoal(Base):
    __tablename__ = "rep_monthly_goals"
    __table_args__ = (
        UniqueConstraint(
            "organization_id",
            "user_id",
            "year",
            "month",
            name="uq_rep_monthly_goals_user_month",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    year = Column(Integer, nullable=False)
    month = Column(Integer, nullable=False)
    sales_amount = Column(Numeric(14, 2), nullable=False, default=Decimal("0"))
    target_amount = Column(Numeric(14, 2), nullable=False, default=Decimal("100000"))
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

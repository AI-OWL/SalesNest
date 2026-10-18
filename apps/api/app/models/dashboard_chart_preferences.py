"""Dashboard hero-chart preference model."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Column, Date, DateTime, ForeignKey, String, UniqueConstraint, text
from sqlalchemy.dialects.postgresql import ARRAY, UUID

from app.database import Base


class DashboardChartPreference(Base):
    __tablename__ = "dashboard_chart_preferences"
    __table_args__ = (
        UniqueConstraint(
            "user_id",
            "dealership_id",
            name="dashboard_chart_preferences_user_dealership_uq",
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    user_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="CASCADE"),
        nullable=False,
    )
    dealership_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    selected_metrics = Column(ARRAY(String), nullable=False, server_default=text("'{}'"))
    time_window = Column(String(16), nullable=False, default="90d")
    custom_window_start = Column(Date, nullable=True)
    custom_window_end = Column(Date, nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

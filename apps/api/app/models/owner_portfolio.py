"""Owner announcements and optional store KPI overlays."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.dialects.postgresql import UUID

from app.database import Base


class OwnerAnnouncement(Base):
    __tablename__ = "owner_announcements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    group_id = Column(
        UUID(as_uuid=True), ForeignKey("organizations.id", ondelete="CASCADE"), nullable=False
    )
    created_by_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    title = Column(String(255), nullable=False)
    body = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class OwnerStoreKpi(Base):
    __tablename__ = "owner_store_kpis"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    lead_to_sale_pct = Column(Float, nullable=True)
    csi_score = Column(Float, nullable=True)
    repair_order_efficiency = Column(Float, nullable=True)
    # Portfolio overlays (used when Hatch telemetry is empty / for QA seed data)
    module_completion_pct = Column(Float, nullable=True)
    active_new_hires = Column(Integer, nullable=True)
    avg_onboarding_days = Column(Float, nullable=True)
    high_risk_dropoffs = Column(Integer, nullable=True)
    avg_quiz_score = Column(Float, nullable=True)
    dna_completion_pct = Column(Float, nullable=True)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

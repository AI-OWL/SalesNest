"""Morning huddle tables (migrations/morning_huddle.sql). rooftop_id = organizations.id."""

import uuid
from datetime import datetime, time, timezone

from sqlalchemy import (
    Boolean,
    Column,
    Date,
    DateTime,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Time,
    UniqueConstraint,
)
from sqlalchemy.dialects.postgresql import UUID

from . import Base


def _now():
    return datetime.now(timezone.utc)


def _fk(target, ondelete="CASCADE", **kw):
    return Column(UUID(as_uuid=True), ForeignKey(target, ondelete=ondelete), **kw)


class InventoryUnit(Base):
    __tablename__ = "inventory_units"
    __table_args__ = (UniqueConstraint("rooftop_id", "vin", name="uq_inventory_units_vin"),)

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rooftop_id = _fk("organizations.id", nullable=False)
    vin = Column(String(32), nullable=False)
    year = Column(Integer, nullable=False)
    make = Column(String(80), nullable=False)
    model = Column(String(120), nullable=False)
    trim = Column(String(120))
    days_on_lot = Column(Integer, nullable=False, default=0)
    spiff_bonus = Column(Numeric(10, 2))
    status = Column(String(16), nullable=False, default="available")
    walkaround_scenario_id = _fk("playground_scenarios.id", "SET NULL")
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)


class CallEvaluation(Base):
    __tablename__ = "call_evaluations"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    session_id = _fk("unified_sessions.id", nullable=False, unique=True)
    rooftop_id = _fk("organizations.id", nullable=False)
    overall_score = Column(Integer)
    flagged = Column(Boolean, nullable=False, default=False)
    flag_reason = Column(String(255))
    reviewed_by_manager = Column(Boolean, nullable=False, default=False)
    reviewed_by = _fk("profiles.id", "SET NULL")
    reviewed_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class RoleplayAssignment(Base):
    __tablename__ = "roleplay_assignments"
    __table_args__ = (
        UniqueConstraint(
            "scenario_id", "rep_id", "assigned_on", name="uq_roleplay_assignments_daily"
        ),
    )

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    rooftop_id = _fk("organizations.id", nullable=False)
    scenario_id = _fk("playground_scenarios.id", nullable=False)
    rep_id = _fk("profiles.id", nullable=False)
    assigned_by = _fk("profiles.id", "SET NULL")
    source_type = Column(String(16), nullable=False)
    assigned_on = Column(Date, nullable=False)
    due_date = Column(DateTime(timezone=True), nullable=False)
    status = Column(String(16), nullable=False, default="assigned")
    created_at = Column(DateTime(timezone=True), nullable=False, default=_now)


class RooftopSettings(Base):
    __tablename__ = "rooftop_settings"

    rooftop_id = _fk("organizations.id", primary_key=True)
    huddle_digest_time = Column(Time, nullable=False, default=time(8, 0))
    timezone = Column(String(64), nullable=False, default="America/Chicago")
    digest_enabled = Column(Boolean, nullable=False, default=True)
    last_digest_on = Column(Date)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=_now, onupdate=_now)

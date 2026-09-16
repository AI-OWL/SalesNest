"""SQLAlchemy models for SalesNest billing, invoices, usage, and webhook logs."""

from __future__ import annotations

import uuid
from datetime import datetime

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.database import Base


class BillingAccount(Base):
    """The Stripe customer for one paying tenant (a rooftop or a group)."""

    __tablename__ = "billing_accounts"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
    )
    billing_mode = Column(String(20), nullable=False, default="dealership")
    stripe_customer_id = Column(String, nullable=True)
    stripe_subscription_id = Column(String, nullable=True)
    plan_type = Column(String(20), nullable=False, default="none")
    billing_interval = Column(String(10), nullable=False, default="month")
    subscription_status = Column(String(30), nullable=False, default="none")
    seat_quantity = Column(Integer, nullable=False, default=3)
    current_period_start = Column(DateTime(timezone=True), nullable=True)
    current_period_end = Column(DateTime(timezone=True), nullable=True)
    cancel_at_period_end = Column(Boolean, nullable=False, default=False)
    canceled_at = Column(DateTime(timezone=True), nullable=True)
    billed_email = Column(String, nullable=True)
    billed_name = Column(String, nullable=True)
    billing_address = Column(JSONB, nullable=False, default=dict)
    tax_id = Column(String, nullable=True)
    extra_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    locations = relationship(
        "BillingAccountLocation",
        back_populates="billing_account",
        cascade="all, delete-orphan",
    )
    entitlements = relationship(
        "PlanEntitlement",
        back_populates="billing_account",
        cascade="all, delete-orphan",
    )
    invoices = relationship(
        "Invoice",
        back_populates="billing_account",
        cascade="all, delete-orphan",
    )


class BillingAccountLocation(Base):
    """A rooftop covered by a portfolio (owner) bill."""

    __tablename__ = "billing_account_locations"

    billing_account_id = Column(
        UUID(as_uuid=True),
        ForeignKey("billing_accounts.id", ondelete="CASCADE"),
        primary_key=True,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        primary_key=True,
        unique=True,
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    billing_account = relationship("BillingAccount", back_populates="locations")


class PlanEntitlement(Base):
    """Versioned caps for a billing account. Current row has effective_until = NULL."""

    __tablename__ = "plan_entitlements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    billing_account_id = Column(
        UUID(as_uuid=True),
        ForeignKey("billing_accounts.id", ondelete="CASCADE"),
        nullable=False,
    )
    plan_type = Column(String(20), nullable=False)
    seat_quantity = Column(Integer, nullable=False)
    voice_minutes_per_rep = Column(Integer, nullable=False)
    call_capture_per_rep = Column(Integer, nullable=False)
    hatch_courses_per_org = Column(Integer, nullable=True)
    hatch_regenerations = Column(Integer, nullable=False, default=3)
    overage_voice_cents = Column(Integer, nullable=False)
    overage_call_capture_cents = Column(Integer, nullable=False)
    overage_hatch_cents = Column(Integer, nullable=False)
    effective_from = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    effective_until = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

    billing_account = relationship("BillingAccount", back_populates="entitlements")


class Invoice(Base):
    """Customer-facing SalesNest invoice. Stripe is the payment ledger."""

    __tablename__ = "invoices"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    billing_account_id = Column(
        UUID(as_uuid=True),
        ForeignKey("billing_accounts.id", ondelete="CASCADE"),
        nullable=False,
    )
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    stripe_invoice_id = Column(String, nullable=True, unique=True)
    invoice_number = Column(String, nullable=False, unique=True)
    status = Column(String(20), nullable=False, default="open")
    currency = Column(String(8), nullable=False, default="usd")
    subtotal_cents = Column(Integer, nullable=False, default=0)
    tax_cents = Column(Integer, nullable=False, default=0)
    total_cents = Column(Integer, nullable=False, default=0)
    amount_paid_cents = Column(Integer, nullable=False, default=0)
    amount_due_cents = Column(Integer, nullable=False, default=0)
    period_start = Column(DateTime(timezone=True), nullable=True)
    period_end = Column(DateTime(timezone=True), nullable=True)
    issued_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    due_at = Column(DateTime(timezone=True), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    hosted_invoice_url = Column(String, nullable=True)
    invoice_pdf_url = Column(String, nullable=True)
    seller_snapshot = Column(JSONB, nullable=False, default=dict)
    buyer_snapshot = Column(JSONB, nullable=False, default=dict)
    line_items = Column(JSONB, nullable=False, default=list)
    notes = Column(Text, nullable=True)
    email_sent_at = Column(DateTime(timezone=True), nullable=True)
    email_to = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=datetime.utcnow,
        onupdate=datetime.utcnow,
    )

    billing_account = relationship("BillingAccount", back_populates="invoices")


class ProcessedEvent(Base):
    """Idempotency log. event_id is the Stripe event id (or other provider id)."""

    __tablename__ = "processed_events"

    event_id = Column(String, primary_key=True)
    provider = Column(String, nullable=False, default="stripe")
    payload_hash = Column(String, nullable=True)
    processed_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class ProcessingError(Base):
    """Webhook / worker failures with a full stack trace."""

    __tablename__ = "processing_errors"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    stage = Column(String, nullable=False)
    error_message = Column(Text, nullable=False)
    stack_trace = Column(Text, nullable=True)
    event_id = Column(String, nullable=True)
    organization_id = Column(UUID(as_uuid=True), nullable=True)
    extra = Column(JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, server_default=func.now())


class UsageEvent(Base):
    """Append-only billable (or observability) event."""

    __tablename__ = "usage_events"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    billing_account_id = Column(
        UUID(as_uuid=True),
        ForeignKey("billing_accounts.id", ondelete="SET NULL"),
        nullable=True,
    )
    rep_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    event_type = Column(String, nullable=False)
    unit_count = Column(Numeric(12, 4), nullable=False, default=1)
    cogs_cents_at_event = Column(Integer, nullable=True)
    billing_period_start = Column(DateTime(timezone=True), nullable=True)
    billing_period_end = Column(DateTime(timezone=True), nullable=True)
    extra_metadata = Column("metadata", JSONB, nullable=False, default=dict)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class BillingPeriodRollup(Base):
    """Pre-aggregated usage for dashboards and overage invoices."""

    __tablename__ = "billing_period_rollups"
    __table_args__ = ()

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    billing_account_id = Column(
        UUID(as_uuid=True),
        ForeignKey("billing_accounts.id", ondelete="SET NULL"),
        nullable=True,
    )
    rep_id = Column(
        UUID(as_uuid=True), ForeignKey("profiles.id", ondelete="SET NULL"), nullable=True
    )
    period_start = Column(DateTime(timezone=True), nullable=False)
    period_end = Column(DateTime(timezone=True), nullable=False)
    voice_minutes = Column(Numeric(12, 4), nullable=False, default=0)
    call_capture_calls = Column(Integer, nullable=False, default=0)
    hatch_courses = Column(Integer, nullable=False, default=0)
    cogs_cents = Column(Integer, nullable=False, default=0)
    overage_cents = Column(Integer, nullable=False, default=0)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class PinnedUnitCost(Base):
    """Versioned COGS per event type."""

    __tablename__ = "pinned_unit_costs"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    event_type = Column(String, nullable=False)
    cogs_cents = Column(Integer, nullable=False)
    effective_from = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)
    effective_until = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)


class MeetingAnalysis(Base):
    """Saved output from the payment-gated meeting / coaching agent."""

    __tablename__ = "meeting_analyses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    org_id = Column(
        UUID(as_uuid=True),
        ForeignKey("organizations.id", ondelete="CASCADE"),
        nullable=False,
    )
    created_by_id = Column(
        UUID(as_uuid=True),
        ForeignKey("profiles.id", ondelete="SET NULL"),
        nullable=True,
    )
    executive_summary = Column(Text, nullable=True)
    action_items = Column(JSONB, nullable=False, default=list)
    objections = Column(JSONB, nullable=False, default=list)
    sentiment = Column(String, nullable=True)
    source = Column(String, nullable=True)
    created_at = Column(DateTime(timezone=True), nullable=False, default=datetime.utcnow)

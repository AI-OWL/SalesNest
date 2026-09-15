"""Request and response shapes for billing APIs."""

from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

BillingMode = Literal["dealership", "portfolio"]
BillingInterval = Literal["month", "year"]


class CheckoutRequest(BaseModel):
    plan_type: str = Field(..., description="starter | growth | pro")
    interval: BillingInterval = "month"
    seat_quantity: int = Field(3, ge=3, le=500)
    billing_mode: BillingMode = "dealership"
    location_ids: list[UUID] = Field(default_factory=list)
    success_path: str = "/billing/success"
    cancel_path: str = "/billing"


class CheckoutResponse(BaseModel):
    url: str
    session_id: str


class PortalResponse(BaseModel):
    url: str


class LocationCoverageOut(BaseModel):
    id: UUID
    name: str
    kind: str
    covered: bool


class PlanOut(BaseModel):
    id: str
    name: str
    price_per_seat_month: float
    annual_per_seat: float
    annual_effective_month: float
    min_seats: int
    voice_minutes_per_rep: int
    call_capture_per_rep: int
    hatch_courses_per_org: Optional[int] = None
    features: list[str]
    contact_sales: bool
    stripe_price_ready: bool


class InvoiceLineOut(BaseModel):
    description: str
    quantity: float
    unit_amount_cents: int
    amount_cents: int
    kind: str = "seat"


class InvoiceOut(BaseModel):
    id: UUID
    invoice_number: str
    status: str
    currency: str
    subtotal_cents: int
    tax_cents: int
    total_cents: int
    amount_paid_cents: int
    amount_due_cents: int
    period_start: Optional[datetime] = None
    period_end: Optional[datetime] = None
    issued_at: datetime
    paid_at: Optional[datetime] = None
    hosted_invoice_url: Optional[str] = None
    invoice_pdf_url: Optional[str] = None
    seller: dict
    buyer: dict
    line_items: list[InvoiceLineOut]
    notes: Optional[str] = None
    email_sent_at: Optional[datetime] = None
    html: Optional[str] = None


class UsageMeterOut(BaseModel):
    used: float
    included: Optional[float] = None
    remaining: Optional[float] = None
    overage: float = 0
    unit: str


class SubscriptionOut(BaseModel):
    billing_account_id: Optional[UUID] = None
    organization_id: UUID
    organization_name: str
    billing_mode: BillingMode
    payer_role: str
    inherited: bool
    inherited_from_name: Optional[str] = None
    plan_type: str
    plan_label: str
    interval: str
    status: str
    access_allowed: bool
    seat_quantity: int
    seat_used: int
    current_period_start: Optional[datetime] = None
    current_period_end: Optional[datetime] = None
    cancel_at_period_end: bool = False
    billed_email: Optional[str] = None
    billed_name: Optional[str] = None
    stripe_configured: bool
    monthly_cost: Optional[float] = None
    locations: list[LocationCoverageOut] = Field(default_factory=list)
    can_checkout: bool
    checkout_blocked_reason: Optional[str] = None
    voice: UsageMeterOut
    call_capture: UsageMeterOut
    courses: UsageMeterOut
    invoices: list[InvoiceOut] = Field(default_factory=list)
    plans: list[PlanOut] = Field(default_factory=list)


class AgentStreamRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=8000)
    thread_id: Optional[str] = None

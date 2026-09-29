"""
SalesNest plan catalog — the source of truth for prices and caps.

Numbers come from docs/SalesNest Pricing Plan.md.
Stripe Price IDs come from environment variables (not hardcoded).
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Optional

from app.core.config import settings

# Locked overage rates (Section 6 of the pricing spec).
OVERAGE_VOICE_CENTS = 15  # $0.15 per extra voice minute
OVERAGE_CALL_CAPTURE_CENTS = 65  # $0.65 per extra captured call
OVERAGE_HATCH_CENTS = 87  # $0.87 per extra Hatch course / regen
HATCH_INCLUDED_REGENERATIONS = 3

ANNUAL_DISCOUNT_PCT = 10
MIN_SEATS = 3
MAX_SEATS = 500

PAID_STATUSES = frozenset({"active", "trialing"})
BLOCKED_STATUSES = frozenset({"past_due", "canceled", "unpaid", "incomplete_expired", "none", ""})


@dataclass(frozen=True)
class Plan:
    """One published SalesNest plan."""

    id: str
    name: str
    price_per_seat_month_cents: int
    min_seats: int
    voice_minutes_per_rep: int
    call_capture_per_rep: int
    hatch_courses_per_org: Optional[int]
    features: tuple[str, ...]
    contact_sales: bool = False
    priority_analysis: bool = False

    @property
    def annual_per_seat_cents(self) -> int:
        monthly_year = self.price_per_seat_month_cents * 12
        return int(round(monthly_year * (100 - ANNUAL_DISCOUNT_PCT) / 100))

    @property
    def annual_effective_month_cents(self) -> int:
        return int(round(self.annual_per_seat_cents / 12))


PLANS: dict[str, Plan] = {
    "starter": Plan(
        id="starter",
        name="Starter",
        price_per_seat_month_cents=6900,
        min_seats=MIN_SEATS,
        voice_minutes_per_rep=50,
        call_capture_per_rep=4,
        hatch_courses_per_org=3,
        features=(
            "Full product: Company Information, onboarding, AI course generation",
            "50 voice minutes per rep / month",
            "4 call-capture reviews per rep / month",
            "3 Hatch courses per organization / month",
            "3 extra course regenerations included",
            "Lesson video included",
            "No setup or onboarding fee",
        ),
    ),
    "growth": Plan(
        id="growth",
        name="Growth",
        price_per_seat_month_cents=9900,
        min_seats=MIN_SEATS,
        voice_minutes_per_rep=100,
        call_capture_per_rep=8,
        hatch_courses_per_org=8,
        features=(
            "Everything in Starter",
            "100 voice minutes per rep / month",
            "8 call-capture reviews per rep / month",
            "8 Hatch courses per organization / month",
            "3 extra course regenerations included",
            "Lesson video included",
            "No setup or onboarding fee",
        ),
    ),
    "pro": Plan(
        id="pro",
        name="Pro",
        price_per_seat_month_cents=14900,
        min_seats=MIN_SEATS,
        voice_minutes_per_rep=175,
        call_capture_per_rep=15,
        hatch_courses_per_org=20,
        priority_analysis=True,
        features=(
            "Everything in Growth",
            "175 voice minutes per rep / month",
            "15 call-capture reviews per rep / month, priority analysis",
            "Full Hatch generation (soft cap 20 courses / org / month)",
            "3 extra course regenerations included",
            "Lesson video included",
            "No setup or onboarding fee",
        ),
    ),
    "enterprise": Plan(
        id="enterprise",
        name="Enterprise",
        price_per_seat_month_cents=0,
        min_seats=MIN_SEATS,
        voice_minutes_per_rep=175,
        call_capture_per_rep=15,
        hatch_courses_per_org=None,
        contact_sales=True,
        priority_analysis=True,
        features=(
            "Custom seats, minutes, and call-capture volume",
            "SSO, SLA, and dedicated capacity",
            "One contract across every location",
            "Custom DNA / compliance configuration",
            "No setup or onboarding fee",
        ),
    ),
}

# Fallback seat caps when nobody has bought a plan yet (trial / unpaid).
UNPAID_SEAT_LIMIT = MIN_SEATS

PLAN_LABELS = {plan_id: plan.name for plan_id, plan in PLANS.items()}
PLAN_LABELS["none"] = "No plan"
PLAN_LABELS["free"] = "No plan"


def get_plan(plan_id: str | None) -> Plan | None:
    if not plan_id:
        return None
    key = plan_id.strip().lower()
    if key in {"free", "none"}:
        return None
    return PLANS.get(key)


def list_checkout_plans() -> list[Plan]:
    return [p for p in PLANS.values() if not p.contact_sales]


def clamp_seats(quantity: int | None) -> int:
    n = int(quantity or MIN_SEATS)
    if n < MIN_SEATS:
        return MIN_SEATS
    if n > MAX_SEATS:
        return MAX_SEATS
    return n


def monthly_cost_cents(plan_id: str, seats: int, interval: str = "month") -> int | None:
    plan = get_plan(plan_id)
    if plan is None or plan.contact_sales:
        return None
    seats = clamp_seats(seats)
    if interval == "year":
        return plan.annual_per_seat_cents * seats
    return plan.price_per_seat_month_cents * seats


def stripe_price_id(plan_id: str, interval: str) -> str:
    """Look up the live Stripe Price ID from env. Empty means checkout is not wired yet."""
    key = plan_id.strip().lower()
    period = "ANNUAL" if interval == "year" else "MONTHLY"
    attr = f"STRIPE_PRICE_{key.upper()}_{period}"
    return str(getattr(settings, attr, "") or "").strip()


def plan_id_from_price_id(price_id: str | None) -> str | None:
    if not price_id:
        return None
    for plan in PLANS.values():
        if plan.contact_sales:
            continue
        if price_id == stripe_price_id(plan.id, "month"):
            return plan.id
        if price_id == stripe_price_id(plan.id, "year"):
            return plan.id
    return None


def interval_from_price_id(price_id: str | None) -> str:
    if not price_id:
        return "month"
    for plan in PLANS.values():
        if plan.contact_sales:
            continue
        if price_id == stripe_price_id(plan.id, "year"):
            return "year"
    return "month"


def seller_snapshot() -> dict:
    """Legal seller block printed on every SalesNest invoice."""
    return {
        "legal_name": settings.SALESNEST_LEGAL_NAME,
        "entity": settings.SALESNEST_LEGAL_ENTITY,
        "email": settings.SALESNEST_BILLING_EMAIL,
        "support_email": settings.SALESNEST_SUPPORT_EMAIL,
        "address": settings.SALESNEST_LEGAL_ADDRESS,
        "tax_id": settings.SALESNEST_TAX_ID,
        "website": "https://salesnest.org",
    }


def entitlement_values(plan_id: str, seats: int) -> dict:
    plan = get_plan(plan_id)
    seats = clamp_seats(seats)
    if plan is None:
        return {
            "plan_type": "none",
            "seat_quantity": seats,
            "voice_minutes_per_rep": 0,
            "call_capture_per_rep": 0,
            "hatch_courses_per_org": 0,
            "hatch_regenerations": HATCH_INCLUDED_REGENERATIONS,
            "overage_voice_cents": OVERAGE_VOICE_CENTS,
            "overage_call_capture_cents": OVERAGE_CALL_CAPTURE_CENTS,
            "overage_hatch_cents": OVERAGE_HATCH_CENTS,
        }
    return {
        "plan_type": plan.id,
        "seat_quantity": seats,
        "voice_minutes_per_rep": plan.voice_minutes_per_rep,
        "call_capture_per_rep": plan.call_capture_per_rep,
        "hatch_courses_per_org": plan.hatch_courses_per_org,
        "hatch_regenerations": HATCH_INCLUDED_REGENERATIONS,
        "overage_voice_cents": OVERAGE_VOICE_CENTS,
        "overage_call_capture_cents": OVERAGE_CALL_CAPTURE_CENTS,
        "overage_hatch_cents": OVERAGE_HATCH_CENTS,
    }

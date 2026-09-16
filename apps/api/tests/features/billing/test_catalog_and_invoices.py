from app.features.billing.catalog import (
    ANNUAL_DISCOUNT_PCT,
    MIN_SEATS,
    OVERAGE_HATCH_CENTS,
    OVERAGE_VOICE_CENTS,
    clamp_seats,
    entitlement_values,
    get_plan,
    monthly_cost_cents,
    seller_snapshot,
)
from app.features.billing.entitlements import is_access_allowed
from app.features.billing.invoices import normalize_line_items, render_invoice_html


def test_published_prices_match_the_pricing_plan():
    starter = get_plan("starter")
    growth = get_plan("growth")
    pro = get_plan("pro")
    assert starter is not None and starter.price_per_seat_month_cents == 6900
    assert growth is not None and growth.price_per_seat_month_cents == 9900
    assert pro is not None and pro.price_per_seat_month_cents == 14900
    assert starter.min_seats == MIN_SEATS == 3
    assert ANNUAL_DISCOUNT_PCT == 10
    assert starter.annual_per_seat_cents == 74520
    assert growth.annual_per_seat_cents == 106920
    assert pro.annual_per_seat_cents == 160920


def test_seat_floor_and_monthly_math():
    assert clamp_seats(1) == 3
    assert clamp_seats(12) == 12
    assert monthly_cost_cents("growth", 10, "month") == 99000
    assert monthly_cost_cents("starter", 3, "year") == 74520 * 3


def test_overage_rates_are_locked():
    values = entitlement_values("starter", 5)
    assert values["voice_minutes_per_rep"] == 50
    assert values["call_capture_per_rep"] == 4
    assert values["hatch_courses_per_org"] == 3
    assert values["overage_voice_cents"] == OVERAGE_VOICE_CENTS == 15
    assert values["overage_hatch_cents"] == OVERAGE_HATCH_CENTS == 87
    assert values["seat_quantity"] == 5


def test_access_gate():
    assert is_access_allowed("active")
    assert is_access_allowed("trialing")
    assert not is_access_allowed("past_due")
    assert not is_access_allowed("canceled")
    assert not is_access_allowed("none")


def test_salesnest_invoice_has_seller_buyer_and_totals():
    seller = {
        "legal_name": "SalesNest",
        "entity": "SalesNest",
        "email": "billing@salesnest.org",
        "support_email": "info@salesnest.org",
        "address": "United States",
        "tax_id": "",
    }
    buyer = {
        "name": "Jane Owner",
        "legal_name": "Coughlin Auto Group",
        "email": "jane@coughlin.test",
        "locations": ["Pataskala", "Newark"],
        "city": "Columbus",
        "region": "OH",
        "country": "US",
    }
    lines = normalize_line_items(
        [
            {
                "description": "Growth plan — per seat / month",
                "quantity": 8,
                "unit_amount_cents": 9900,
                "amount_cents": 79200,
                "kind": "seat",
            },
            {
                "description": "Voice minute overage",
                "quantity": 12,
                "unit_amount_cents": 15,
                "amount_cents": 180,
                "kind": "overage_voice",
            },
        ]
    )
    html = render_invoice_html(
        invoice_number="SN-2026-001234",
        status="paid",
        currency="usd",
        seller=seller,
        buyer=buyer,
        line_items=lines,
        subtotal_cents=79380,
        tax_cents=0,
        total_cents=79380,
        amount_paid_cents=79380,
        amount_due_cents=0,
        issued_at=None,
        due_at=None,
        paid_at=None,
        period_start=None,
        period_end=None,
        hosted_invoice_url="https://invoice.stripe.com/example",
        notes="Plan: Growth · 8 seats · Monthly billing.",
    )
    assert "SN-2026-001234" in html
    assert "SalesNest" in html
    assert "Coughlin Auto Group" in html
    assert "jane@coughlin.test" in html
    assert "Pataskala" in html
    assert "$792.00" in html
    assert "$793.80" in html
    assert "PAID" in html
    assert "billing@salesnest.org" in html
    assert seller_snapshot()["legal_name"]

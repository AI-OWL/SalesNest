"""Checkout, portal, and subscription snapshot for admins and owners."""

from __future__ import annotations

import logging
from urllib.parse import urljoin
from uuid import UUID

from fastapi import HTTPException
from sqlalchemy.orm import Session

from app.core.config import settings
from app.features.auth.context import AuthContext
from app.features.auth.role_model import is_owner_role
from app.features.owner_portfolio.tenancy import list_child_dealerships
from app.models.billing import BillingAccount, Invoice
from app.models.organizations import Organization
from app.models.profiles import Profile

from .catalog import MIN_SEATS, PLANS, list_checkout_plans, stripe_price_id
from .entitlements import (
    allowed_location_ids,
    clamp_seat_quantity,
    count_seats_used,
    count_seats_used_many,
    display_plan_label,
    estimated_monthly_dollars,
    is_access_allowed,
    payer_org_for_checkout,
    resolve_billing_for_org,
    set_location_coverage,
)
from .invoices import invoice_to_out
from .schemas import CheckoutRequest
from .stripe_client import (
    StripeNotConfigured,
    create_checkout_session,
    create_customer,
    create_portal_session,
    stripe_configured,
)
from .usage import usage_for_resolved

logger = logging.getLogger(__name__)


def _frontend_url(path: str) -> str:
    base = (settings.FRONTEND_URL or "http://localhost:3000").rstrip("/") + "/"
    clean = path if path.startswith("/") else f"/{path}"
    return urljoin(base, clean.lstrip("/"))


def _plans_out() -> list[dict]:
    rows = []
    listed = list(list_checkout_plans()) + [p for p in PLANS.values() if p.contact_sales]
    for plan in listed:
        rows.append(
            {
                "id": plan.id,
                "name": plan.name,
                "price_per_seat_month": round(plan.price_per_seat_month_cents / 100, 2),
                "annual_per_seat": round(plan.annual_per_seat_cents / 100, 2),
                "annual_effective_month": round(plan.annual_effective_month_cents / 100, 2),
                "min_seats": plan.min_seats,
                "voice_minutes_per_rep": plan.voice_minutes_per_rep,
                "call_capture_per_rep": plan.call_capture_per_rep,
                "hatch_courses_per_org": plan.hatch_courses_per_org,
                "features": list(plan.features),
                "contact_sales": plan.contact_sales,
                "stripe_price_ready": (
                    bool(stripe_price_id(plan.id, "month")) if not plan.contact_sales else False
                ),
            }
        )
    return rows


def _ensure_account(
    db: Session,
    *,
    payer: Organization,
    billing_mode: str,
    billed_email: str,
    billed_name: str,
) -> BillingAccount:
    account = db.query(BillingAccount).filter(BillingAccount.organization_id == payer.id).first()
    if account is None:
        account = BillingAccount(
            organization_id=payer.id,
            billing_mode=billing_mode,
            billed_email=billed_email,
            billed_name=billed_name or payer.name,
            plan_type="none",
            subscription_status="none",
            seat_quantity=MIN_SEATS,
        )
        db.add(account)
        db.flush()
    else:
        account.billing_mode = billing_mode
        if billed_email:
            account.billed_email = billed_email
        if billed_name:
            account.billed_name = billed_name
    return account


def get_subscription_snapshot(db: Session, auth: AuthContext) -> dict:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    resolved = resolve_billing_for_org(db, auth.org_id)
    if resolved is None:
        raise HTTPException(status_code=404, detail="Organization not found")

    account = resolved.account
    org = resolved.org
    empty_usage = {
        "voice": {
            "used": 0,
            "included": None,
            "remaining": None,
            "overage": 0,
            "unit": "minutes",
        },
        "call_capture": {
            "used": 0,
            "included": None,
            "remaining": None,
            "overage": 0,
            "unit": "calls",
        },
        "courses": {
            "used": 0,
            "included": None,
            "remaining": None,
            "overage": 0,
            "unit": "courses",
        },
    }
    # Usage totals can scan large tables. Never let them pin a DB connection for
    # minutes — that exhausts QueuePool and makes /health time out on the VM.
    usage = empty_usage
    if account:
        try:
            usage = usage_for_resolved(db, resolved)
        except Exception:
            logger.exception(
                "billing.subscription_usage_failed org_id=%s",
                auth.org_id,
            )
            usage = empty_usage
            try:
                db.rollback()
            except Exception:
                pass

    locations = []
    group = org
    if is_owner_role(auth.role):
        home_id = auth.home_org_id or org.id
        group = db.query(Organization).filter(Organization.id == home_id).first() or org
        if group.parent_id:
            parent = db.query(Organization).filter(Organization.id == group.parent_id).first()
            if parent:
                group = parent
        covered = set(resolved.covered_location_ids)
        for child in list_child_dealerships(db, group.id):
            locations.append(
                {
                    "id": child.id,
                    "name": child.name,
                    "kind": child.kind or "dealership",
                    "covered": (not covered) or child.id in covered,
                }
            )
    else:
        locations.append(
            {
                "id": org.id,
                "name": org.name,
                "kind": org.kind or "dealership",
                "covered": True,
            }
        )

    seat_used = (
        count_seats_used_many(db, [loc["id"] for loc in locations if loc["covered"]])
        if is_owner_role(auth.role)
        else count_seats_used(db, org.id)
    )

    status = (account.subscription_status if account else "none") or "none"
    plan_type = (account.plan_type if account else "none") or "none"
    seats = int(account.seat_quantity) if account else MIN_SEATS
    interval = (account.billing_interval if account else "month") or "month"
    inherited = resolved.inherited
    covered_by_owner = inherited and is_access_allowed(status)

    can_checkout = True
    blocked = None
    if covered_by_owner and not is_owner_role(auth.role):
        can_checkout = False
        blocked = (
            f"Your owner already pays for this location on the "
            f"{display_plan_label(plan_type)} plan."
        )

    invoices: list[dict] = []
    if account:
        rows = (
            db.query(Invoice)
            .filter(Invoice.billing_account_id == account.id)
            .order_by(Invoice.issued_at.desc())
            .limit(25)
            .all()
        )
        invoices = [invoice_to_out(row, include_html=False) for row in rows]

    return {
        "billing_account_id": account.id if account else None,
        "organization_id": org.id,
        "organization_name": org.name,
        "billing_mode": (
            account.billing_mode
            if account
            else ("portfolio" if is_owner_role(auth.role) else "dealership")
        ),
        "payer_role": "owner" if is_owner_role(auth.role) else "admin",
        "inherited": inherited,
        "inherited_from_name": resolved.inherited_from.name if resolved.inherited_from else None,
        "plan_type": plan_type,
        "plan_label": display_plan_label(plan_type),
        "interval": interval,
        "status": status,
        "access_allowed": is_access_allowed(status),
        "seat_quantity": seats,
        "seat_used": seat_used,
        "current_period_start": account.current_period_start if account else None,
        "current_period_end": account.current_period_end if account else None,
        "cancel_at_period_end": bool(account.cancel_at_period_end) if account else False,
        "billed_email": account.billed_email if account else auth.email,
        "billed_name": account.billed_name if account else (auth.profile.full_name or ""),
        "stripe_configured": stripe_configured(),
        "monthly_cost": estimated_monthly_dollars(plan_type, seats, interval),
        "locations": locations,
        "can_checkout": can_checkout,
        "checkout_blocked_reason": blocked,
        "voice": usage["voice"],
        "call_capture": usage["call_capture"],
        "courses": usage["courses"],
        "invoices": invoices,
        "plans": _plans_out(),
    }


def start_checkout(db: Session, auth: AuthContext, payload: CheckoutRequest) -> dict:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    plan_id = payload.plan_type.strip().lower()
    if plan_id == "enterprise":
        raise HTTPException(
            status_code=400,
            detail="Enterprise is quoted by SalesNest. Email info@salesnest.org.",
        )

    price_id = stripe_price_id(plan_id, payload.interval)
    if not price_id:
        raise HTTPException(
            status_code=503,
            detail=(
                f"Stripe Price ID for {plan_id} ({payload.interval}) is not set. "
                "Add STRIPE_PRICE_* env vars before taking live payments."
            ),
        )

    snapshot = get_subscription_snapshot(db, auth)
    if not snapshot["can_checkout"]:
        raise HTTPException(status_code=409, detail=snapshot["checkout_blocked_reason"])

    try:
        payer = payer_org_for_checkout(
            db,
            org_id=auth.org_id,
            home_org_id=auth.home_org_id,
            role=auth.role,
            billing_mode=payload.billing_mode,
        )
        location_ids = allowed_location_ids(
            db,
            payer=payer,
            requested=payload.location_ids,
            role=auth.role,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    seats = clamp_seat_quantity(payload.seat_quantity)
    profile: Profile = auth.profile
    billed_name = (profile.full_name or "").strip() or payer.name
    billed_email = (auth.email or profile.email or "").strip()
    if not billed_email:
        raise HTTPException(status_code=400, detail="A billing email is required on your profile")

    account = _ensure_account(
        db,
        payer=payer,
        billing_mode=payload.billing_mode,
        billed_email=billed_email,
        billed_name=billed_name,
    )
    set_location_coverage(db, account, location_ids)
    db.flush()

    try:
        if not account.stripe_customer_id:
            customer = create_customer(
                email=billed_email,
                name=billed_name,
                metadata={
                    "org_id": str(payer.id),
                    "billing_account_id": str(account.id),
                    "supabase_user_id": str(auth.user_id),
                },
            )
            account.stripe_customer_id = customer.id
            db.flush()

        metadata = {
            "org_id": str(payer.id),
            "billing_account_id": str(account.id),
            "plan_type": plan_id,
            "interval": payload.interval,
            "billing_mode": payload.billing_mode,
            "seat_quantity": str(seats),
            "location_ids": ",".join(str(x) for x in location_ids),
            "payer_user_id": str(auth.user_id),
        }
        session = create_checkout_session(
            customer_id=account.stripe_customer_id,
            price_id=price_id,
            quantity=seats,
            success_url=_frontend_url(f"{payload.success_path}?session_id={{CHECKOUT_SESSION_ID}}"),
            cancel_url=_frontend_url(payload.cancel_path),
            metadata=metadata,
            trial_days=int(settings.BILLING_TRIAL_DAYS or 0),
        )
    except StripeNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception("stripe_checkout_failed org=%s", payer.id)
        raise HTTPException(status_code=502, detail="Could not start Stripe Checkout") from exc

    db.commit()
    return {"url": session.url, "session_id": session.id}


def start_portal(db: Session, auth: AuthContext) -> dict:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    resolved = resolve_billing_for_org(db, auth.org_id)
    account = resolved.account if resolved else None
    if account is None or not account.stripe_customer_id:
        raise HTTPException(status_code=400, detail="No Stripe customer on this account yet")
    if resolved and resolved.inherited and not is_owner_role(auth.role):
        raise HTTPException(
            status_code=403,
            detail="This location is billed by the owner. Ask them to manage payment.",
        )
    try:
        session = create_portal_session(
            customer_id=account.stripe_customer_id,
            return_url=_frontend_url("/billing"),
        )
    except StripeNotConfigured as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except Exception as exc:
        logger.exception("stripe_portal_failed")
        raise HTTPException(status_code=502, detail="Could not open the billing portal") from exc
    return {"url": session.url}


def get_invoice(
    db: Session, auth: AuthContext, invoice_id: UUID, include_html: bool = True
) -> dict:
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")
    resolved = resolve_billing_for_org(db, auth.org_id)
    invoice = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    allowed_orgs = {auth.org_id}
    if resolved and resolved.account:
        allowed_orgs.add(resolved.account.organization_id)
        allowed_orgs.update(resolved.covered_location_ids)
    if invoice.organization_id not in allowed_orgs and invoice.billing_account_id != (
        resolved.account.id if resolved and resolved.account else None
    ):
        raise HTTPException(status_code=404, detail="Invoice not found")
    return invoice_to_out(invoice, include_html=include_html)

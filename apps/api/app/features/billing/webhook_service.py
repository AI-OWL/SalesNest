"""
Stripe webhook handlers.

Never trust the frontend. Access is turned on here, after Stripe's signature
is verified and the event id is recorded so we do not apply it twice.
"""

from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timezone
from typing import Any
from uuid import UUID

from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.orm import Session

from app.models.billing import BillingAccount, Invoice, ProcessedEvent
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.subscriptions import Subscription

from .catalog import interval_from_price_id, plan_id_from_price_id
from .entitlements import replace_entitlement, set_location_coverage, sync_org_stripe_fields
from .invoices import buyer_snapshot_from_account, send_invoice_email, upsert_invoice
from .stripe_client import retrieve_subscription

logger = logging.getLogger(__name__)


def payload_hash(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def claim_event(db: Session, event_id: str, provider: str, digest: str) -> bool:
    """Return True if this process owns the event. False = already processed."""
    stmt = (
        insert(ProcessedEvent)
        .values(event_id=event_id, provider=provider, payload_hash=digest)
        .on_conflict_do_nothing(index_elements=["event_id"])
    )
    result = db.execute(stmt)
    db.flush()
    return int(result.rowcount or 0) > 0


def _ts(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    try:
        return datetime.fromtimestamp(int(value), tz=timezone.utc)
    except (TypeError, ValueError, OSError):
        return None


def _as_id(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, str):
        return value
    return getattr(value, "id", None) or str(value)


def _account_by_stripe(
    db: Session,
    *,
    subscription_id: str | None,
    customer_id: str | None,
    billing_account_id: str | None,
) -> BillingAccount | None:
    if billing_account_id:
        try:
            uid = UUID(str(billing_account_id))
        except (ValueError, TypeError):
            uid = None
        if uid:
            row = db.query(BillingAccount).filter(BillingAccount.id == uid).first()
            if row:
                return row
    if subscription_id:
        row = (
            db.query(BillingAccount)
            .filter(BillingAccount.stripe_subscription_id == subscription_id)
            .first()
        )
        if row:
            return row
    if customer_id:
        return (
            db.query(BillingAccount)
            .filter(BillingAccount.stripe_customer_id == customer_id)
            .first()
        )
    return None


def _sync_legacy_subscription(db: Session, account: BillingAccount) -> None:
    """Keep the old user-level subscriptions table in step so older screens do not lie."""
    org_id = account.organization_id
    payer = (
        db.query(Profile)
        .filter(Profile.organization_id == org_id, Profile.role.in_(["owner", "admin"]))
        .order_by(Profile.created_at.asc())
        .first()
    )
    if payer is None:
        return
    row = (
        db.query(Subscription)
        .filter(Subscription.user_id == payer.id)
        .order_by(Subscription.updated_at.desc().nullslast())
        .first()
    )
    if row is None:
        row = Subscription(user_id=payer.id, organization_id=org_id, plan_type=account.plan_type)
        db.add(row)
    row.organization_id = org_id
    row.stripe_customer_id = account.stripe_customer_id
    row.stripe_subscription_id = account.stripe_subscription_id
    row.plan_type = account.plan_type
    row.status = account.subscription_status
    row.current_period_start = account.current_period_start
    row.current_period_end = account.current_period_end
    row.cancel_at_period_end = account.cancel_at_period_end
    row.canceled_at = account.canceled_at


def apply_subscription_object(
    db: Session, subscription: Any, metadata: dict[str, str] | None = None
) -> BillingAccount | None:
    meta = metadata or {}
    stripe_meta = dict(getattr(subscription, "metadata", None) or {})
    merged = {**stripe_meta, **meta}

    items = (
        list(getattr(subscription, "items", None).data or [])
        if getattr(subscription, "items", None)
        else []
    )
    first_item = items[0] if items else None
    price = getattr(first_item, "price", None) if first_item else None
    price_id = _as_id(getattr(price, "id", None) if price is not None else None)
    quantity = int(getattr(first_item, "quantity", None) or merged.get("seat_quantity") or 3)

    plan_type = merged.get("plan_type") or plan_id_from_price_id(price_id) or "starter"
    interval = merged.get("interval") or interval_from_price_id(price_id)

    account = _account_by_stripe(
        db,
        subscription_id=_as_id(getattr(subscription, "id", None)),
        customer_id=_as_id(getattr(subscription, "customer", None)),
        billing_account_id=merged.get("billing_account_id"),
    )
    if account is None:
        logger.error("subscription_account_missing sub=%s", getattr(subscription, "id", None))
        return None

    account.stripe_subscription_id = _as_id(getattr(subscription, "id", None))
    account.stripe_customer_id = (
        _as_id(getattr(subscription, "customer", None)) or account.stripe_customer_id
    )
    account.plan_type = plan_type
    account.billing_interval = interval
    account.subscription_status = str(getattr(subscription, "status", None) or "active")
    account.seat_quantity = max(3, quantity)
    account.current_period_start = _ts(getattr(subscription, "current_period_start", None))
    account.current_period_end = _ts(getattr(subscription, "current_period_end", None))
    account.cancel_at_period_end = bool(getattr(subscription, "cancel_at_period_end", False))
    canceled_at = getattr(subscription, "canceled_at", None)
    account.canceled_at = _ts(canceled_at)

    location_csv = merged.get("location_ids") or ""
    location_ids: list[UUID] = []
    for raw in location_csv.split(","):
        raw = raw.strip()
        if not raw:
            continue
        try:
            location_ids.append(UUID(raw))
        except ValueError:
            continue
    if account.billing_mode == "portfolio" and location_ids:
        set_location_coverage(db, account, location_ids)
    elif account.billing_mode == "dealership":
        set_location_coverage(db, account, [account.organization_id])

    replace_entitlement(db, account, plan_type, account.seat_quantity)

    org = db.query(Organization).filter(Organization.id == account.organization_id).first()
    if org:
        sync_org_stripe_fields(org, account)
    if account.billing_mode == "portfolio":
        for loc in account.locations or []:
            child = db.query(Organization).filter(Organization.id == loc.organization_id).first()
            if child:
                child.subscription_status = account.subscription_status

    _sync_legacy_subscription(db, account)
    return account


def handle_checkout_completed(db: Session, session_obj: Any) -> None:
    meta = dict(getattr(session_obj, "metadata", None) or {})
    subscription_id = _as_id(getattr(session_obj, "subscription", None))
    customer_id = _as_id(getattr(session_obj, "customer", None))
    account = _account_by_stripe(
        db,
        subscription_id=subscription_id,
        customer_id=customer_id,
        billing_account_id=meta.get("billing_account_id"),
    )
    if account is None:
        logger.error("checkout_account_missing session=%s", getattr(session_obj, "id", None))
        return
    if customer_id:
        account.stripe_customer_id = customer_id
    if subscription_id:
        account.stripe_subscription_id = subscription_id
        sub = retrieve_subscription(subscription_id)
        apply_subscription_object(db, sub, metadata=meta)
    billed_email = getattr(session_obj, "customer_details", None)
    email = None
    name = None
    if billed_email is not None:
        email = getattr(billed_email, "email", None)
        name = getattr(billed_email, "name", None)
    if email:
        account.billed_email = email
    if name:
        account.billed_name = name


def handle_subscription_deleted(db: Session, subscription: Any) -> None:
    account = apply_subscription_object(db, subscription)
    if account is None:
        return
    account.subscription_status = "canceled"
    account.canceled_at = account.canceled_at or datetime.now(timezone.utc)
    org = db.query(Organization).filter(Organization.id == account.organization_id).first()
    if org:
        org.subscription_status = "canceled"


def _kind_from_description(description: str, plan_type: str | None) -> str:
    lower = (description or "").lower()
    if "overage" in lower and "voice" in lower:
        return "overage_voice"
    if "overage" in lower and "call" in lower:
        return "overage_call"
    if "overage" in lower and "hatch" in lower:
        return "overage_hatch"
    if "discount" in lower or "credit" in lower:
        return "discount"
    if "tax" in lower:
        return "tax"
    if plan_type:
        return "seat"
    return "seat"


def handle_invoice_payment(
    db: Session, stripe_invoice: Any, *, failed: bool = False
) -> Invoice | None:
    subscription_id = _as_id(getattr(stripe_invoice, "subscription", None))
    customer_id = _as_id(getattr(stripe_invoice, "customer", None))
    meta = dict(getattr(stripe_invoice, "metadata", None) or {})
    account = _account_by_stripe(
        db,
        subscription_id=subscription_id,
        customer_id=customer_id,
        billing_account_id=meta.get("billing_account_id"),
    )
    if account is None:
        logger.info(
            "invoice_without_account stripe_invoice=%s", getattr(stripe_invoice, "id", None)
        )
        return None

    if failed:
        account.subscription_status = "past_due"
        org = db.query(Organization).filter(Organization.id == account.organization_id).first()
        if org:
            org.subscription_status = "past_due"
        _sync_legacy_subscription(db, account)
        status = "past_due"
    else:
        if account.subscription_status in {"past_due", "incomplete", "none"}:
            account.subscription_status = "active"
        org = db.query(Organization).filter(Organization.id == account.organization_id).first()
        if org and account.subscription_status == "active":
            org.subscription_status = "active"
        _sync_legacy_subscription(db, account)
        status = (
            "paid"
            if int(getattr(stripe_invoice, "amount_paid", 0) or 0) > 0
            else str(getattr(stripe_invoice, "status", None) or "open")
        )

    org = db.query(Organization).filter(Organization.id == account.organization_id).first()
    if org is None:
        return None

    covered_names: list[str] = []
    for loc in account.locations or []:
        child = db.query(Organization).filter(Organization.id == loc.organization_id).first()
        if child:
            covered_names.append(child.name)

    lines: list[dict] = []
    stripe_lines = getattr(getattr(stripe_invoice, "lines", None), "data", None) or []
    for line in stripe_lines:
        description = str(getattr(line, "description", None) or "SalesNest subscription")
        quantity = float(getattr(line, "quantity", None) or 1)
        amount = int(getattr(line, "amount", None) or 0)
        unit = int(round(amount / quantity)) if quantity else amount
        lines.append(
            {
                "description": description,
                "quantity": quantity,
                "unit_amount_cents": unit,
                "amount_cents": amount,
                "kind": _kind_from_description(description, account.plan_type),
            }
        )

    period_start = _ts(getattr(stripe_invoice, "period_start", None))
    period_end = _ts(getattr(stripe_invoice, "period_end", None))
    if not period_start:
        period_start = account.current_period_start
    if not period_end:
        period_end = account.current_period_end

    paid_at = None
    transitions = getattr(stripe_invoice, "status_transitions", None)
    if transitions is not None:
        paid_at = _ts(getattr(transitions, "paid_at", None))
    if not paid_at and not failed:
        paid_at = datetime.now(timezone.utc)

    customer_email = getattr(stripe_invoice, "customer_email", None)
    customer_name = getattr(stripe_invoice, "customer_name", None)
    if customer_email:
        account.billed_email = customer_email
    if customer_name:
        account.billed_name = customer_name

    invoice = upsert_invoice(
        db,
        account=account,
        org=org,
        stripe_invoice_id=_as_id(getattr(stripe_invoice, "id", None)),
        status=status,
        currency=str(getattr(stripe_invoice, "currency", None) or "usd"),
        subtotal_cents=int(getattr(stripe_invoice, "subtotal", None) or 0),
        tax_cents=int(getattr(stripe_invoice, "tax", None) or 0),
        total_cents=int(getattr(stripe_invoice, "total", None) or 0),
        amount_paid_cents=int(getattr(stripe_invoice, "amount_paid", None) or 0),
        amount_due_cents=int(getattr(stripe_invoice, "amount_due", None) or 0),
        period_start=period_start,
        period_end=period_end,
        issued_at=_ts(getattr(stripe_invoice, "created", None)),
        due_at=_ts(getattr(stripe_invoice, "due_date", None)),
        paid_at=None if failed else paid_at,
        hosted_invoice_url=getattr(stripe_invoice, "hosted_invoice_url", None),
        invoice_pdf_url=getattr(stripe_invoice, "invoice_pdf", None),
        line_items=lines,
        buyer=buyer_snapshot_from_account(db, account, org, covered_names),
        notes=(
            f"Plan: {account.plan_type.title()} · "
            f"{account.seat_quantity} seats · "
            f"{'Annual' if account.billing_interval == 'year' else 'Monthly'} billing. "
            "Overage (voice, call-capture, Hatch) is billed at period close when usage exceeds the plan allotment."
        ),
        stripe_number=getattr(stripe_invoice, "number", None),
    )
    invoice.email_to = account.billed_email or (invoice.buyer_snapshot or {}).get("email")
    if not failed:
        send_invoice_email(invoice)
    return invoice


def dispatch_event(db: Session, event: Any) -> str:
    event_type = str(getattr(event, "type", "") or "")
    obj = event.data.object
    if event_type == "checkout.session.completed":
        handle_checkout_completed(db, obj)
        return event_type
    if event_type in {"customer.subscription.created", "customer.subscription.updated"}:
        apply_subscription_object(db, obj)
        return event_type
    if event_type == "customer.subscription.deleted":
        handle_subscription_deleted(db, obj)
        return event_type
    if event_type in {"invoice.paid", "invoice.payment_succeeded"}:
        handle_invoice_payment(db, obj, failed=False)
        return event_type
    if event_type == "invoice.payment_failed":
        handle_invoice_payment(db, obj, failed=True)
        return event_type
    logger.info("stripe_event_ignored type=%s", event_type)
    return event_type

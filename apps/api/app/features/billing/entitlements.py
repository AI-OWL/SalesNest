"""
Who is allowed to use SalesNest, and under which plan.

Read this first if you are new:

1. A dealership admin pays for their own rooftop.
2. A group owner can pay once for several rooftops (portfolio).
3. If a rooftop is on an active owner bill, the admin does not pay again.
4. Access is granted only from Stripe webhooks (status active or trialing).
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.role_model import is_owner_role
from app.features.owner_portfolio.tenancy import list_child_dealerships
from app.models.billing import BillingAccount, BillingAccountLocation, PlanEntitlement
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation

from .catalog import (
    BLOCKED_STATUSES,
    MIN_SEATS,
    PAID_STATUSES,
    PLAN_LABELS,
    UNPAID_SEAT_LIMIT,
    clamp_seats,
    entitlement_values,
    monthly_cost_cents,
)


def _now() -> datetime:
    return datetime.now(timezone.utc)


@dataclass
class ResolvedBilling:
    """The bill that currently covers this organization (or unpaid)."""

    org: Organization
    account: Optional[BillingAccount]
    entitlement: Optional[PlanEntitlement]
    inherited: bool
    inherited_from: Optional[Organization]
    covered_location_ids: list[UUID]


def is_access_allowed(status: str | None) -> bool:
    return (status or "").strip().lower() in PAID_STATUSES


def count_seats_used(db: Session, organization_id: UUID) -> int:
    members = db.query(Profile).filter(Profile.organization_id == organization_id).count()
    pending = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == organization_id,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .count()
    )
    return int(members + pending)


def count_seats_used_many(db: Session, organization_ids: list[UUID]) -> int:
    if not organization_ids:
        return 0
    return sum(count_seats_used(db, oid) for oid in organization_ids)


def current_entitlement(account: BillingAccount | None) -> PlanEntitlement | None:
    if account is None:
        return None
    rows = list(account.entitlements or [])
    open_rows = [row for row in rows if row.effective_until is None]
    if open_rows:
        return sorted(open_rows, key=lambda r: r.effective_from or _now(), reverse=True)[0]
    if rows:
        return sorted(rows, key=lambda r: r.effective_from or _now(), reverse=True)[0]
    return None


def _account_for_org(db: Session, org_id: UUID) -> BillingAccount | None:
    return (
        db.query(BillingAccount)
        .filter(BillingAccount.organization_id == org_id)
        .first()
    )


def _coverage_ids(account: BillingAccount | None) -> list[UUID]:
    if account is None:
        return []
    return [loc.organization_id for loc in (account.locations or [])]


def resolve_billing_for_org(db: Session, org_id: UUID) -> ResolvedBilling | None:
    org = db.query(Organization).filter(Organization.id == org_id).first()
    if org is None:
        return None

    direct = _account_for_org(db, org.id)
    parent = None
    parent_account = None
    if org.parent_id:
        parent = db.query(Organization).filter(Organization.id == org.parent_id).first()
        if parent:
            parent_account = _account_for_org(db, parent.id)

    # Owner portfolio bill wins when it is active and lists this rooftop.
    if (
        parent_account
        and parent_account.billing_mode == "portfolio"
        and is_access_allowed(parent_account.subscription_status)
    ):
        covered = _coverage_ids(parent_account)
        if not covered or org.id in covered:
            return ResolvedBilling(
                org=org,
                account=parent_account,
                entitlement=current_entitlement(parent_account),
                inherited=True,
                inherited_from=parent,
                covered_location_ids=covered,
            )

    if direct and is_access_allowed(direct.subscription_status):
        return ResolvedBilling(
            org=org,
            account=direct,
            entitlement=current_entitlement(direct),
            inherited=False,
            inherited_from=None,
            covered_location_ids=_coverage_ids(direct),
        )

    # Show the unpaid / past_due bill so the UI can prompt checkout.
    if direct:
        return ResolvedBilling(
            org=org,
            account=direct,
            entitlement=current_entitlement(direct),
            inherited=False,
            inherited_from=None,
            covered_location_ids=_coverage_ids(direct),
        )

    if parent_account:
        return ResolvedBilling(
            org=org,
            account=parent_account,
            entitlement=current_entitlement(parent_account),
            inherited=parent_account.billing_mode == "portfolio",
            inherited_from=parent,
            covered_location_ids=_coverage_ids(parent_account),
        )

    return ResolvedBilling(
        org=org,
        account=None,
        entitlement=None,
        inherited=False,
        inherited_from=None,
        covered_location_ids=[],
    )


def seat_limit_for_org(db: Session, organization_id: UUID) -> int:
    resolved = resolve_billing_for_org(db, organization_id)
    if resolved is None or resolved.account is None:
        return UNPAID_SEAT_LIMIT
    if not is_access_allowed(resolved.account.subscription_status):
        return UNPAID_SEAT_LIMIT
    if resolved.entitlement:
        return max(MIN_SEATS, int(resolved.entitlement.seat_quantity))
    return max(MIN_SEATS, int(resolved.account.seat_quantity or MIN_SEATS))


def plan_type_for_org(db: Session, organization_id: UUID) -> str:
    resolved = resolve_billing_for_org(db, organization_id)
    if resolved is None or resolved.account is None:
        return "none"
    if not is_access_allowed(resolved.account.subscription_status):
        return resolved.account.plan_type or "none"
    return (resolved.account.plan_type or "none").lower()


def require_paid_access(db: Session, organization_id: UUID) -> ResolvedBilling:
    """Raise-friendly helper used by the agent stream (HTTP 402)."""
    resolved = resolve_billing_for_org(db, organization_id)
    if resolved is None:
        raise PermissionError("Organization not found")
    status = (resolved.account.subscription_status if resolved.account else "none") or "none"
    if not is_access_allowed(status):
        raise PermissionError(status)
    return resolved


def replace_entitlement(db: Session, account: BillingAccount, plan_type: str, seats: int) -> PlanEntitlement:
    now = _now()
    for row in list(account.entitlements or []):
        if row.effective_until is None:
            row.effective_until = now
    values = entitlement_values(plan_type, seats)
    row = PlanEntitlement(billing_account_id=account.id, **values)
    db.add(row)
    db.flush()
    return row


def set_location_coverage(db: Session, account: BillingAccount, location_ids: list[UUID]) -> None:
    (
        db.query(BillingAccountLocation)
        .filter(BillingAccountLocation.billing_account_id == account.id)
        .delete(synchronize_session=False)
    )
    if location_ids:
        (
            db.query(BillingAccountLocation)
            .filter(BillingAccountLocation.organization_id.in_(location_ids))
            .delete(synchronize_session=False)
        )
    seen: set[UUID] = set()
    for loc_id in location_ids:
        if loc_id in seen:
            continue
        seen.add(loc_id)
        db.add(
            BillingAccountLocation(
                billing_account_id=account.id,
                organization_id=loc_id,
            )
        )
    db.flush()


def sync_org_stripe_fields(org: Organization, account: BillingAccount) -> None:
    org.stripe_customer_id = account.stripe_customer_id
    org.stripe_subscription_id = account.stripe_subscription_id
    org.subscription_status = account.subscription_status


def payer_org_for_checkout(
    db: Session,
    *,
    org_id: UUID,
    home_org_id: UUID | None,
    role: str,
    billing_mode: str,
) -> Organization:
    """Pick the org that will own the Stripe customer.

    Owner + portfolio → group org.
    Everyone else → the dealership they are acting in.
    """
    acting = db.query(Organization).filter(Organization.id == org_id).first()
    if acting is None:
        raise ValueError("Organization not found")

    if billing_mode == "portfolio":
        if not is_owner_role(role):
            raise PermissionError("Only an owner can pay for multiple branches")
        group_id = home_org_id or org_id
        group = db.query(Organization).filter(Organization.id == group_id).first()
        if group is None:
            raise ValueError("Owner group not found")
        if group.parent_id:
            parent = db.query(Organization).filter(Organization.id == group.parent_id).first()
            if parent:
                group = parent
        return group

    return acting


def allowed_location_ids(
    db: Session,
    *,
    payer: Organization,
    requested: list[UUID],
    role: str,
) -> list[UUID]:
    if (payer.kind or "dealership") == "group" or is_owner_role(role):
        children = list_child_dealerships(db, payer.id)
        allowed = {child.id for child in children}
        if not requested:
            return [child.id for child in children]
        bad = [loc for loc in requested if loc not in allowed]
        if bad:
            raise PermissionError("One or more locations are not in your group")
        return list(requested)
    return [payer.id]


def display_plan_label(plan_type: str | None) -> str:
    key = (plan_type or "none").lower()
    return PLAN_LABELS.get(key, key.title())


def estimated_monthly_dollars(plan_type: str | None, seats: int, interval: str) -> float | None:
    cents = monthly_cost_cents(plan_type or "", seats, "month" if interval != "year" else "year")
    if cents is None:
        return None
    if interval == "year":
        return round(cents / 12 / 100, 2)
    return round(cents / 100, 2)


def clamp_seat_quantity(value: int | None) -> int:
    return clamp_seats(value)

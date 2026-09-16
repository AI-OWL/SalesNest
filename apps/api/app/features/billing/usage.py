"""Usage event logging and simple period totals."""

from __future__ import annotations

from datetime import datetime, timezone
from decimal import Decimal
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.billing import PinnedUnitCost, UsageEvent
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.training_sessions import TrainingSession

from .entitlements import ResolvedBilling


def current_cogs_cents(db: Session, event_type: str) -> int | None:
    row = (
        db.query(PinnedUnitCost)
        .filter(PinnedUnitCost.event_type == event_type, PinnedUnitCost.effective_until.is_(None))
        .first()
    )
    return int(row.cogs_cents) if row else None


def record_usage_event(
    db: Session,
    *,
    organization_id: UUID,
    event_type: str,
    unit_count: float = 1,
    rep_id: UUID | None = None,
    billing_account_id: UUID | None = None,
    period_start: datetime | None = None,
    period_end: datetime | None = None,
    metadata: dict | None = None,
) -> UsageEvent:
    event = UsageEvent(
        organization_id=organization_id,
        billing_account_id=billing_account_id,
        rep_id=rep_id,
        event_type=event_type,
        unit_count=Decimal(str(unit_count)),
        cogs_cents_at_event=current_cogs_cents(db, event_type),
        billing_period_start=period_start,
        billing_period_end=period_end,
        extra_metadata=metadata or {},
    )
    db.add(event)
    db.flush()
    return event


def _aware(value: datetime | None) -> datetime | None:
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def period_voice_minutes(
    db: Session, org_id: UUID, start: datetime | None, end: datetime | None
) -> float:
    """Voice + practice minutes from completed training sessions in this org."""
    from app.models.profiles import Profile

    profile_ids = [
        row[0] for row in db.query(Profile.id).filter(Profile.organization_id == org_id).all()
    ]
    if not profile_ids:
        return 0.0
    q = db.query(func.coalesce(func.sum(TrainingSession.duration_seconds), 0)).filter(
        TrainingSession.user_id.in_(profile_ids),
        TrainingSession.status == "completed",
        TrainingSession.completed_at.isnot(None),
    )
    if start:
        q = q.filter(TrainingSession.completed_at >= start)
    if end:
        q = q.filter(TrainingSession.completed_at < end)
    seconds = q.scalar() or 0
    return round(float(seconds) / 60, 1)


def period_call_captures(
    db: Session, org_id: UUID, start: datetime | None, end: datetime | None
) -> int:
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress

    q = (
        db.query(func.count(HatchCallAttempt.id))
        .join(HatchModuleProgress, HatchCallAttempt.module_progress_id == HatchModuleProgress.id)
        .join(HatchEnrollment, HatchModuleProgress.enrollment_id == HatchEnrollment.id)
        .filter(HatchEnrollment.organization_id == org_id)
    )
    if start:
        q = q.filter(HatchCallAttempt.created_at >= start)
    if end:
        q = q.filter(HatchCallAttempt.created_at < end)
    return int(q.scalar() or 0)


def period_courses(db: Session, org_id: UUID, start: datetime | None, end: datetime | None) -> int:
    q = db.query(func.count(HatchCourse.id)).filter(
        HatchCourse.organization_id == org_id,
        HatchCourse.is_active.is_(True),
    )
    created = getattr(HatchCourse, "created_at", None)
    if created is not None:
        if start:
            q = q.filter(HatchCourse.created_at >= start)
        if end:
            q = q.filter(HatchCourse.created_at < end)
    return int(q.scalar() or 0)


def meter(
    used: float,
    included: float | None,
    unit: str,
) -> dict:
    remaining = None
    overage = 0.0
    if included is not None:
        remaining = max(0.0, float(included) - float(used))
        overage = max(0.0, float(used) - float(included))
    return {
        "used": used,
        "included": included,
        "remaining": remaining,
        "overage": overage,
        "unit": unit,
    }


def usage_for_resolved(db: Session, resolved: ResolvedBilling) -> dict:
    account = resolved.account
    entitlement = resolved.entitlement
    start = _aware(account.current_period_start) if account else None
    end = _aware(account.current_period_end) if account else None
    org_id = resolved.org.id
    seats = (
        int(entitlement.seat_quantity) if entitlement else (account.seat_quantity if account else 0)
    )

    voice_used = period_voice_minutes(db, org_id, start, end)
    calls_used = period_call_captures(db, org_id, start, end)
    courses_used = period_courses(db, org_id, start, end)

    voice_included = (entitlement.voice_minutes_per_rep * seats) if entitlement and seats else None
    calls_included = (entitlement.call_capture_per_rep * seats) if entitlement and seats else None
    courses_included = entitlement.hatch_courses_per_org if entitlement else None

    return {
        "voice": meter(voice_used, voice_included, "minutes"),
        "call_capture": meter(
            float(calls_used),
            float(calls_included) if calls_included is not None else None,
            "calls",
        ),
        "courses": meter(
            float(courses_used),
            float(courses_included) if courses_included is not None else None,
            "courses",
        ),
    }

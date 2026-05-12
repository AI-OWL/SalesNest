"""
backend/app/features/hatch_admin/notification_service.py

Admin-facing notification system for Hatch.
Tracks team rep events: course completions, activity completions,
improper activity flags, attention-needed signals, and training time deficits.

Usage (drop into any service):
    from app.features.hatch_admin.notification_service import notify_admin

    notify_admin(
        db=db,
        organization_id=enrollment.organization_id,
        event_type="course_completed",
        rep_id=user_id,
        rep_name=rep_name,
        course_id=course_id,
        course_name=course_name,
    )
"""

from __future__ import annotations

import logging
import uuid
from datetime import datetime, timezone, timedelta
from typing import Any, Dict, List, Literal, Optional

from sqlalchemy import Column, Boolean, DateTime, Enum, String, Text
from sqlalchemy import func, text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Session

from app.database import Base, get_db_session

logger = logging.getLogger(__name__)

AdminNotifType = Literal[
    "course_completed",
    "activity_completed",
    "improper_activity",
    "attention_needed",
    "training_time_deficit",
]

# ---------------------------------------------------------------------------
# ORM Model
# ---------------------------------------------------------------------------

class AdminNotification(Base):
    __tablename__ = "admin_notifications"

    id              = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    organization_id = Column(UUID(as_uuid=True), nullable=False, index=True)
    type            = Column(String, nullable=False)
    title           = Column(Text, nullable=False)
    body            = Column(Text, nullable=True)
    action_url      = Column(Text, nullable=True)
    action_label    = Column(Text, nullable=True)
    rep_id          = Column(UUID(as_uuid=True), nullable=True, index=True)
    rep_name        = Column(Text, nullable=True)
    course_id       = Column(UUID(as_uuid=True), nullable=True)
    course_name     = Column(Text, nullable=True)
    module_id       = Column(UUID(as_uuid=True), nullable=True)
    module_name     = Column(Text, nullable=True)
    metadata_       = Column("metadata", JSONB, default=dict)
    is_read         = Column(Boolean, default=False, nullable=False)
    created_at      = Column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


# ---------------------------------------------------------------------------
# Title / body templates
# ---------------------------------------------------------------------------

def _build_payload(
    event_type: AdminNotifType,
    rep_name: str,
    course_name: Optional[str] = None,
    module_name: Optional[str] = None,
    achieved_minutes: Optional[int] = None,
    assigned_minutes: Optional[int] = None,
    reason: Optional[str] = None,
    rep_id_str: Optional[str] = None,
    course_id_str: Optional[str] = None,
    module_id_str: Optional[str] = None,
) -> Dict[str, Any]:
    """Return title, body, action_url, action_label for each event type."""

    rep_url = f"/hatch/admin/reps/{rep_id_str}" if rep_id_str else "/hatch/admin/reps"

    if event_type == "course_completed":
        return dict(
            title=f"{rep_name} completed a course",
            body=f"{rep_name} finished \"{course_name or 'a course'}\" and is ready for the next one.",
            action_url=rep_url,
            action_label="View rep",
        )

    if event_type == "activity_completed":
        mod = module_name or "an activity"
        course = course_name or "a course"
        return dict(
            title=f"{rep_name} completed an activity",
            body=f"Finished \"{mod}\" in \"{course}\".",
            action_url=rep_url,
            action_label="View progress",
        )

    if event_type == "improper_activity":
        detail = reason or "Flagged for review — check the rep's recent activity."
        return dict(
            title=f"Improper activity — {rep_name}",
            body=detail,
            action_url=rep_url,
            action_label="Review rep",
        )

    if event_type == "attention_needed":
        detail = reason or f"{rep_name} may be stuck or not progressing as expected."
        course_part = f" in \"{course_name}\"" if course_name else ""
        return dict(
            title=f"{rep_name} needs attention{course_part}",
            body=detail,
            action_url=rep_url,
            action_label="View rep",
        )

    if event_type == "training_time_deficit":
        a = achieved_minutes or 0
        t = assigned_minutes or 0
        deficit = max(0, t - a)
        return dict(
            title=f"{rep_name} is behind on training time",
            body=(
                f"Completed {a} min of {t} min assigned this week "
                f"({deficit} min short). Consider following up."
            ),
            action_url=rep_url,
            action_label="View rep",
        )

    return dict(title=f"Notification — {rep_name}", body=None, action_url=None, action_label=None)


# ---------------------------------------------------------------------------
# Core write function
# ---------------------------------------------------------------------------

def notify_admin(
    db: Session,
    organization_id: Any,
    event_type: AdminNotifType,
    rep_id: Any,
    rep_name: str,
    course_id: Any = None,
    course_name: Optional[str] = None,
    module_id: Any = None,
    module_name: Optional[str] = None,
    achieved_minutes: Optional[int] = None,
    assigned_minutes: Optional[int] = None,
    reason: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> AdminNotification:
    """
    Insert one admin notification row. Supabase Realtime will push it live
    to any subscribed admin clients instantly.

    Call this inside an existing db session that is already flushed/committed,
    or pass a fresh session — it flushes but does NOT commit (caller owns the tx).
    """
    rep_id_str    = str(rep_id) if rep_id else None
    course_id_str = str(course_id) if course_id else None
    module_id_str = str(module_id) if module_id else None

    payload = _build_payload(
        event_type=event_type,
        rep_name=rep_name,
        course_name=course_name,
        module_name=module_name,
        achieved_minutes=achieved_minutes,
        assigned_minutes=assigned_minutes,
        reason=reason,
        rep_id_str=rep_id_str,
        course_id_str=course_id_str,
        module_id_str=module_id_str,
    )

    notif = AdminNotification(
        organization_id=uuid.UUID(str(organization_id)),
        type=event_type,
        title=payload["title"],
        body=payload.get("body"),
        action_url=payload.get("action_url"),
        action_label=payload.get("action_label"),
        rep_id=uuid.UUID(rep_id_str) if rep_id_str else None,
        rep_name=rep_name,
        course_id=uuid.UUID(course_id_str) if course_id_str else None,
        course_name=course_name,
        module_id=uuid.UUID(module_id_str) if module_id_str else None,
        module_name=module_name,
        metadata_=metadata or {},
    )
    db.add(notif)
    db.flush()
    logger.info(
        "admin_notification created type=%s rep=%s org=%s",
        event_type, rep_name, organization_id,
    )
    return notif


# ---------------------------------------------------------------------------
# Read helpers (used by the API route)
# ---------------------------------------------------------------------------

def get_admin_notifications(
    db: Session,
    organization_id: Any,
    filter: str = "all",       # "all" | "unread" | "read"
    page: int = 1,
    limit: int = 20,
) -> Dict[str, Any]:
    org_uuid = uuid.UUID(str(organization_id))
    query = (
        db.query(AdminNotification)
        .filter(AdminNotification.organization_id == org_uuid)
    )

    if filter == "unread":
        query = query.filter(AdminNotification.is_read == False)
    elif filter == "read":
        query = query.filter(AdminNotification.is_read == True)

    total = query.count()
    unread_count = (
        db.query(func.count(AdminNotification.id))
        .filter(
            AdminNotification.organization_id == org_uuid,
            AdminNotification.is_read == False,
        )
        .scalar() or 0
    )

    rows = (
        query.order_by(AdminNotification.created_at.desc())
        .offset((page - 1) * limit)
        .limit(limit)
        .all()
    )

    has_more = (page * limit) < total

    # Tab counts (unread per type group)
    type_counts = _type_counts(db, org_uuid)

    return {
        "notifications": [_serialize(n) for n in rows],
        "total": total,
        "unread_count": int(unread_count),
        "has_more": has_more,
        "counts": {
            "all": int(unread_count),
            "unread": int(unread_count),
            **type_counts,
        },
    }


def mark_read(db: Session, organization_id: Any, notification_ids: List[str]) -> int:
    org_uuid = uuid.UUID(str(organization_id))
    uuids = [uuid.UUID(i) for i in notification_ids]
    updated = (
        db.query(AdminNotification)
        .filter(
            AdminNotification.organization_id == org_uuid,
            AdminNotification.id.in_(uuids),
        )
        .all()
    )
    for n in updated:
        n.is_read = True
    db.flush()
    return len(updated)


def mark_all_read(db: Session, organization_id: Any) -> int:
    org_uuid = uuid.UUID(str(organization_id))
    rows = (
        db.query(AdminNotification)
        .filter(
            AdminNotification.organization_id == org_uuid,
            AdminNotification.is_read == False,
        )
        .all()
    )
    for n in rows:
        n.is_read = True
    db.flush()
    return len(rows)


def delete_notification(db: Session, organization_id: Any, notification_id: str) -> bool:
    org_uuid = uuid.UUID(str(organization_id))
    n = (
        db.query(AdminNotification)
        .filter(
            AdminNotification.organization_id == org_uuid,
            AdminNotification.id == uuid.UUID(notification_id),
        )
        .first()
    )
    if not n:
        return False
    db.delete(n)
    db.flush()
    return True


# ---------------------------------------------------------------------------
# Internal helpers
# ---------------------------------------------------------------------------

def _serialize(n: AdminNotification) -> Dict[str, Any]:
    ts = n.created_at
    if ts and ts.tzinfo is None:
        ts = ts.replace(tzinfo=timezone.utc)
    return {
        "id": str(n.id),
        "type": n.type,
        "title": n.title,
        "body": n.body,
        "action_url": n.action_url,
        "action_label": n.action_label,
        "rep_id": str(n.rep_id) if n.rep_id else None,
        "rep_name": n.rep_name,
        "course_id": str(n.course_id) if n.course_id else None,
        "course_name": n.course_name,
        "module_id": str(n.module_id) if n.module_id else None,
        "module_name": n.module_name,
        "is_read": n.is_read,
        "created_at": ts.isoformat() if ts else None,
    }


def _type_counts(db: Session, org_uuid: uuid.UUID) -> Dict[str, int]:
    """Unread count per notification type (for tab badges)."""
    rows = (
        db.query(AdminNotification.type, func.count(AdminNotification.id))
        .filter(
            AdminNotification.organization_id == org_uuid,
            AdminNotification.is_read == False,
        )
        .group_by(AdminNotification.type)
        .all()
    )
    return {t: c for t, c in rows}


# ---------------------------------------------------------------------------
# Training time deficit check (call from a daily cron/APScheduler job)
# ---------------------------------------------------------------------------

def check_training_deficits(
    db: Session,
    organization_id: Any,
    assigned_minutes_per_week: int = 60,
) -> List[AdminNotification]:
    """
    Compare each rep's training time this week against their quota.
    Call this from a scheduled job (e.g. every Monday morning or daily).

    Example with APScheduler in your main.py:
        from apscheduler.schedulers.asyncio import AsyncIOScheduler
        scheduler = AsyncIOScheduler()

        @scheduler.scheduled_job("cron", day_of_week="mon", hour=9)
        def weekly_deficit_check():
            with get_db_session() as db:
                check_training_deficits(db, organization_id=YOUR_ORG_ID)

        scheduler.start()
    """
    from app.models.hatch_enrollments import HatchEnrollment
    from app.models.hatch_module_progress import HatchModuleProgress
    from app.models.profiles import Profile

    org_uuid = uuid.UUID(str(organization_id))
    week_start = datetime.now(timezone.utc) - timedelta(days=7)

    enrollments = (
        db.query(HatchEnrollment)
        .filter(
            HatchEnrollment.organization_id == org_uuid,
            HatchEnrollment.status.in_(["enrolled", "in_progress"]),
        )
        .all()
    )

    created: List[AdminNotification] = []
    for enr in enrollments:
        # Sum time_spent_seconds across all module progress updated this week
        result = (
            db.query(func.coalesce(func.sum(HatchModuleProgress.time_spent_seconds), 0))
            .filter(
                HatchModuleProgress.enrollment_id == enr.id,
                HatchModuleProgress.updated_at >= week_start,
            )
            .scalar()
        )
        achieved_seconds = int(result or 0)
        achieved_minutes = achieved_seconds // 60

        if achieved_minutes < assigned_minutes_per_week:
            # Look up rep name
            profile = db.query(Profile).filter(Profile.id == enr.user_id).first()
            rep_name = "Unknown"
            if profile:
                if profile.full_name and str(profile.full_name).strip():
                    rep_name = str(profile.full_name).strip()
                elif profile.email:
                    rep_name = profile.email.split("@")[0]

            notif = notify_admin(
                db=db,
                organization_id=org_uuid,
                event_type="training_time_deficit",
                rep_id=enr.user_id,
                rep_name=rep_name,
                achieved_minutes=achieved_minutes,
                assigned_minutes=assigned_minutes_per_week,
            )
            created.append(notif)

    logger.info(
        "training_deficit_check org=%s flagged=%d reps", organization_id, len(created)
    )
    return created
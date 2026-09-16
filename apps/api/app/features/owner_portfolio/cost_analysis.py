"""Branch-scoped Training Hub consumption, seat usage, and plan allowances.

Honesty contract: seats, minutes, and course caps come from the live billing
account (SalesNest pricing plan). Dollar amounts are catalog list prices;
Stripe Checkout still requires live Price IDs in env before money moves.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from uuid import UUID

from sqlalchemy.orm import Session

from app.features.auth.context import AuthContext
from app.features.billing.catalog import PLAN_LABELS as BILLING_PLAN_LABELS
from app.features.billing.entitlements import (
    estimated_monthly_dollars,
    resolve_billing_for_org,
    seat_limit_for_org,
)
from app.models.hatch_call_attempts import HatchCallAttempt
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.hatch_modules import HatchModule
from app.models.hatch_quiz_attempts import HatchQuizAttempt
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation
from app.models.training_sessions import TrainingSession

from .schemas import (
    CostAnalysisOut,
    CostCourseUsageOut,
    CostRepUsageOut,
    CostTrendPointOut,
    EnrollmentFunnelOut,
    SeatUsageOut,
    UsageAllowanceOut,
)
from .tenancy import selected_unit_id

TREND_MONTHS = 6
FALLBACK_PERIOD_DAYS = 30

PLAN_LABELS = {
    **BILLING_PLAN_LABELS,
    "free": "No plan",
    "none": "No plan",
    "pro": BILLING_PLAN_LABELS.get("pro", "Pro"),
    "enterprise": BILLING_PLAN_LABELS.get("enterprise", "Enterprise"),
}


def _aware(value: datetime | None) -> datetime | None:
    """Rows written with naive utcnow still need to compare against aware bounds."""
    if value is None:
        return None
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _minutes(seconds: float | int | None) -> float:
    return round(float(seconds or 0) / 60, 1)


def _month_key(value: datetime) -> str:
    return f"{value.year:04d}-{value.month:02d}"


def _month_starts(now: datetime, count: int) -> list[datetime]:
    """Month-start boundaries, oldest first, ending with the current month."""
    starts: list[datetime] = []
    cursor = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    for _ in range(count):
        starts.append(cursor)
        cursor = (cursor - timedelta(days=1)).replace(day=1)
    return list(reversed(starts))


def _empty_payload() -> CostAnalysisOut:
    zero = UsageAllowanceOut(used=0, limit=None, remaining=None)
    return CostAnalysisOut(
        branchId=None,
        branchName=None,
        planType="free",
        planLabel="Free",
        subscriptionStatus=None,
        periodStart=None,
        periodEnd=None,
        periodLabel="No branch selected",
        periodSource="none",
        assumedMonthlyCost=None,
        pricingConfigured=False,
        seats=SeatUsageOut(
            members=0,
            pendingInvites=0,
            used=0,
            limit=0,
            remaining=0,
            planLimit=0,
            workspaceCap=None,
        ),
        minutes=zero,
        courses=zero,
        practiceMinutes=0,
        callMinutes=0,
        learningMinutes=0,
        voiceSessions=0,
        textSessions=0,
        avgSessionMinutes=0,
        publishedCourses=0,
        draftCourses=0,
        archivedCourses=0,
        modulesCreated=0,
        modulesReady=0,
        trainingSessions=0,
        activeLearners=0,
        enrollments=0,
        quizAttempts=0,
        callAttempts=0,
        funnel=EnrollmentFunnelOut(enrolled=0, inProgress=0, completed=0, graduated=0),
        trend=[],
        repUsage=[],
        courseUsage=[],
    )


def _resolve_group(db: Session, auth: AuthContext) -> Organization | None:
    home_id = auth.home_org_id or auth.org_id
    group = db.query(Organization).filter(Organization.id == home_id).first()
    if group and group.parent_id:
        parent = db.query(Organization).filter(Organization.id == group.parent_id).first()
        if parent:
            return parent
    return group


def _seat_usage(db: Session, unit: Organization, plan_type: str) -> SeatUsageOut:
    """Seat limits come from the paid billing account when one exists."""
    plan_limit = seat_limit_for_org(db, unit.id)

    members = db.query(Profile).filter(Profile.organization_id == unit.id).count()
    pending = (
        db.query(TeamInvitation)
        .filter(
            TeamInvitation.organization_id == unit.id,
            TeamInvitation.status == "pending",
            TeamInvitation.invite_type == "email",
        )
        .count()
    )

    workspace_cap = int(unit.team_size) if unit.team_size and unit.team_size > 0 else None
    limit = min(plan_limit, workspace_cap) if workspace_cap else plan_limit
    used = members + pending

    return SeatUsageOut(
        members=members,
        pendingInvites=pending,
        used=used,
        limit=limit,
        remaining=max(0, limit - used),
        planLimit=plan_limit,
        workspaceCap=workspace_cap,
    )


def build_cost_analysis(db: Session, auth: AuthContext) -> CostAnalysisOut:
    group = _resolve_group(db, auth)
    if not group:
        return _empty_payload()

    unit_id = selected_unit_id(db, auth, group.id)
    if not unit_id:
        return _empty_payload()

    unit = db.query(Organization).filter(Organization.id == unit_id).first()
    if not unit:
        return _empty_payload()

    now = datetime.now(timezone.utc)

    resolved = resolve_billing_for_org(db, unit.id)
    account = resolved.account if resolved else None
    entitlement = resolved.entitlement if resolved else None
    plan_type = ((account.plan_type if account else None) or "none").lower()
    period_start = _aware(account.current_period_start) if account else None
    period_end = _aware(account.current_period_end) if account else None
    if period_start:
        period_source = "subscription"
        period_label = "Current billing period"
    else:
        period_start = now - timedelta(days=FALLBACK_PERIOD_DAYS)
        period_end = now
        period_source = "trailing_30d"
        period_label = f"Trailing {FALLBACK_PERIOD_DAYS} days (no billing period on file)"

    month_starts = _month_starts(now, TREND_MONTHS)
    window_start = min(period_start, month_starts[0])

    profiles = db.query(Profile).filter(Profile.organization_id == unit_id).all()
    profile_ids = [p.id for p in profiles]
    profile_names = {p.id: (p.full_name or p.email or "Unnamed rep") for p in profiles}

    # ── Practice sessions: one fetch covers both the billing period and trend ──
    session_rows: list[tuple[UUID, datetime | None, int | None, str | None]] = []
    if profile_ids:
        session_rows = (
            db.query(
                TrainingSession.user_id,
                TrainingSession.completed_at,
                TrainingSession.duration_seconds,
                TrainingSession.session_type,
            )
            .filter(
                TrainingSession.user_id.in_(profile_ids),
                TrainingSession.status == "completed",
                TrainingSession.completed_at.isnot(None),
                TrainingSession.completed_at >= window_start,
            )
            .all()
        )

    period_seconds = 0
    period_sessions = 0
    voice_sessions = 0
    text_sessions = 0
    per_rep_sessions: dict[UUID, int] = {}
    per_rep_seconds: dict[UUID, int] = {}
    month_buckets: dict[str, dict[str, float]] = {
        _month_key(start): {"minutes": 0.0, "sessions": 0, "calls": 0} for start in month_starts
    }

    for user_id, completed_at, duration, session_type in session_rows:
        completed = _aware(completed_at)
        if completed is None:
            continue
        seconds = int(duration or 0)

        key = _month_key(completed)
        if key in month_buckets:
            month_buckets[key]["minutes"] += seconds / 60
            month_buckets[key]["sessions"] += 1

        in_period = completed >= period_start and (period_end is None or completed < period_end)
        if not in_period:
            continue
        period_sessions += 1
        period_seconds += seconds
        if (session_type or "voice") == "voice":
            voice_sessions += 1
        else:
            text_sessions += 1
        per_rep_sessions[user_id] = per_rep_sessions.get(user_id, 0) + 1
        per_rep_seconds[user_id] = per_rep_seconds.get(user_id, 0) + seconds

    # ── Course library ─────────────────────────────────────────────────────────
    courses = (
        db.query(HatchCourse)
        .filter(HatchCourse.organization_id == unit_id, HatchCourse.is_active.is_(True))
        .order_by(HatchCourse.created_at.desc())
        .all()
    )
    course_ids = [c.id for c in courses]

    modules: list[HatchModule] = []
    if course_ids:
        modules = db.query(HatchModule).filter(HatchModule.course_id.in_(course_ids)).all()
    modules_by_course: dict[UUID, list[HatchModule]] = {}
    for module in modules:
        modules_by_course.setdefault(module.course_id, []).append(module)

    # ── Enrollments and in-module learning ─────────────────────────────────────
    enrollments = db.query(HatchEnrollment).filter(HatchEnrollment.organization_id == unit_id).all()
    enrollment_ids = [e.id for e in enrollments]

    funnel = EnrollmentFunnelOut(
        enrolled=sum(1 for e in enrollments if e.status == "enrolled"),
        inProgress=sum(1 for e in enrollments if e.status == "in_progress"),
        completed=sum(1 for e in enrollments if e.status == "completed"),
        graduated=sum(1 for e in enrollments if e.status == "graduated"),
    )
    enrollments_by_course: dict[UUID, list[HatchEnrollment]] = {}
    per_rep_enrollments: dict[UUID, int] = {}
    for enrollment in enrollments:
        enrollments_by_course.setdefault(enrollment.course_id, []).append(enrollment)
        per_rep_enrollments[enrollment.user_id] = per_rep_enrollments.get(enrollment.user_id, 0) + 1

    progress_rows: list[HatchModuleProgress] = []
    if enrollment_ids:
        progress_rows = (
            db.query(HatchModuleProgress)
            .filter(HatchModuleProgress.enrollment_id.in_(enrollment_ids))
            .all()
        )
    progress_ids = [p.id for p in progress_rows]
    enrollment_owner = {e.id: e.user_id for e in enrollments}

    learning_seconds = 0
    per_rep_learning_seconds: dict[UUID, int] = {}
    per_rep_modules_done: dict[UUID, int] = {}
    for row in progress_rows:
        seconds = int(row.time_spent_seconds or 0)
        learning_seconds += seconds
        owner_id = enrollment_owner.get(row.enrollment_id)
        if owner_id is None:
            continue
        per_rep_learning_seconds[owner_id] = per_rep_learning_seconds.get(owner_id, 0) + seconds
        if row.status == "completed":
            per_rep_modules_done[owner_id] = per_rep_modules_done.get(owner_id, 0) + 1

    quiz_rows: list[tuple[UUID, datetime | None]] = []
    call_rows: list[tuple[UUID, int | None, datetime | None]] = []
    if progress_ids:
        quiz_rows = (
            db.query(HatchQuizAttempt.module_progress_id, HatchQuizAttempt.created_at)
            .filter(HatchQuizAttempt.module_progress_id.in_(progress_ids))
            .all()
        )
        call_rows = (
            db.query(
                HatchCallAttempt.module_progress_id,
                HatchCallAttempt.duration_seconds,
                HatchCallAttempt.created_at,
            )
            .filter(HatchCallAttempt.module_progress_id.in_(progress_ids))
            .all()
        )

    progress_owner = {row.id: enrollment_owner.get(row.enrollment_id) for row in progress_rows}
    per_rep_quiz: dict[UUID, int] = {}
    for progress_id, _created in quiz_rows:
        owner_id = progress_owner.get(progress_id)
        if owner_id:
            per_rep_quiz[owner_id] = per_rep_quiz.get(owner_id, 0) + 1

    call_seconds = 0
    per_rep_calls: dict[UUID, int] = {}
    for progress_id, duration, created_at in call_rows:
        call_seconds += int(duration or 0)
        owner_id = progress_owner.get(progress_id)
        if owner_id:
            per_rep_calls[owner_id] = per_rep_calls.get(owner_id, 0) + 1
        created = _aware(created_at)
        if created is not None:
            key = _month_key(created)
            if key in month_buckets:
                month_buckets[key]["calls"] += 1

    trend = [
        CostTrendPointOut(
            month=_month_key(start),
            label=start.strftime("%b %Y"),
            minutes=round(month_buckets[_month_key(start)]["minutes"], 1),
            sessions=int(month_buckets[_month_key(start)]["sessions"]),
            calls=int(month_buckets[_month_key(start)]["calls"]),
        )
        for start in month_starts
    ]

    rep_usage = [
        CostRepUsageOut(
            id=str(pid),
            name=profile_names.get(pid, "Unnamed rep"),
            sessions=per_rep_sessions.get(pid, 0),
            minutes=_minutes(per_rep_seconds.get(pid, 0)),
            learningMinutes=_minutes(per_rep_learning_seconds.get(pid, 0)),
            enrollments=per_rep_enrollments.get(pid, 0),
            modulesCompleted=per_rep_modules_done.get(pid, 0),
            quizAttempts=per_rep_quiz.get(pid, 0),
            callAttempts=per_rep_calls.get(pid, 0),
        )
        for pid in profile_ids
    ]
    rep_usage = [
        row
        for row in rep_usage
        if row.sessions or row.minutes or row.enrollments or row.learningMinutes
    ]
    rep_usage.sort(key=lambda r: (r.minutes, r.sessions), reverse=True)

    course_usage: list[CostCourseUsageOut] = []
    for course in courses:
        course_modules = modules_by_course.get(course.id, [])
        course_enrollments = enrollments_by_course.get(course.id, [])
        completions = sum(1 for e in course_enrollments if e.status in ("completed", "graduated"))
        course_usage.append(
            CostCourseUsageOut(
                id=str(course.id),
                title=course.title,
                status=course.status,
                modules=len(course_modules),
                readyModules=sum(1 for m in course_modules if m.status == "ready"),
                enrollments=len(course_enrollments),
                completions=completions,
                completionPct=(
                    int(round(completions / len(course_enrollments) * 100))
                    if course_enrollments
                    else None
                ),
                createdAt=course.created_at,
            )
        )

    active_learners = len(
        {e.user_id for e in enrollments if e.status in ("enrolled", "in_progress")}
    )

    seats_qty = (
        int(entitlement.seat_quantity)
        if entitlement
        else (int(account.seat_quantity) if account else 0)
    )
    voice_used = _minutes(period_seconds)
    voice_limit = (
        float(entitlement.voice_minutes_per_rep * seats_qty) if entitlement and seats_qty else None
    )
    course_used = float(len(courses))
    course_limit = (
        float(entitlement.hatch_courses_per_org)
        if entitlement and entitlement.hatch_courses_per_org is not None
        else None
    )
    interval = (account.billing_interval if account else "month") or "month"
    monthly_cost = estimated_monthly_dollars(plan_type, seats_qty or 3, interval)

    return CostAnalysisOut(
        branchId=unit_id,
        branchName=unit.name,
        planType=plan_type,
        planLabel=PLAN_LABELS.get(plan_type, plan_type.title()),
        subscriptionStatus=account.subscription_status if account else None,
        periodStart=period_start,
        periodEnd=period_end,
        periodLabel=period_label,
        periodSource=period_source,
        assumedMonthlyCost=monthly_cost,
        pricingConfigured=True,
        seats=_seat_usage(db, unit, plan_type),
        minutes=UsageAllowanceOut(
            used=voice_used,
            limit=voice_limit,
            remaining=(max(0.0, voice_limit - voice_used) if voice_limit is not None else None),
        ),
        courses=UsageAllowanceOut(
            used=course_used,
            limit=course_limit,
            remaining=(max(0.0, course_limit - course_used) if course_limit is not None else None),
        ),
        practiceMinutes=_minutes(period_seconds),
        callMinutes=_minutes(call_seconds),
        learningMinutes=_minutes(learning_seconds),
        voiceSessions=voice_sessions,
        textSessions=text_sessions,
        avgSessionMinutes=(
            round(_minutes(period_seconds) / period_sessions, 1) if period_sessions else 0
        ),
        publishedCourses=sum(1 for c in courses if c.status == "published"),
        draftCourses=sum(1 for c in courses if c.status == "draft"),
        archivedCourses=sum(1 for c in courses if c.status == "archived"),
        modulesCreated=len(modules),
        modulesReady=sum(1 for m in modules if m.status == "ready"),
        trainingSessions=period_sessions,
        activeLearners=active_learners,
        enrollments=len(enrollments),
        quizAttempts=len(quiz_rows),
        callAttempts=len(call_rows),
        funnel=funnel,
        trend=trend,
        repUsage=rep_usage,
        courseUsage=course_usage,
    )

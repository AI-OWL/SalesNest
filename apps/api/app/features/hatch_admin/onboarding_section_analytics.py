"""Computed DNA / onboarding analytics rows and summary (ported from frontend)."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.hatch_admin.admin_analytics_schemas import (
    DnaAreaHealth,
    DnaAreaRowResponse,
    DnaGapRowResponse,
    DnaHealthBucket,
    DnaSummaryResponse,
    OnboardingDurationBucket,
    OnboardingJourneyResponse,
    OnboardingJourneyStep,
    OnboardingTeamSetupResponse,
    OnboardingTimingResponse,
)
from app.models.company_dna import CompanyDna
from app.models.crm_connections import CRMConnection
from app.models.hatch_courses import HatchCourse
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.organization_onboarding import OrganizationOnboarding
from app.models.organizations import Organization
from app.models.profiles import Profile
from app.models.team_invitations import TeamInvitation
from app.models.training_sessions import TrainingSession
from app.models.workspace import WorkspaceConnection

DNA_GAP_THRESHOLD = 80

DNA_AREA_ORDER: list[str] = [
    "product",
    "objections",
    "icp",
    "competitors",
    "pricing",
]

DNA_AREA_LABELS: dict[str, str] = {
    "product": "Product",
    "objections": "Objections",
    "icp": "ICP",
    "competitors": "Competitors",
    "pricing": "Pricing",
}

_CRM_CONNECTED = {"connected", "syncing"}
_WS_CONNECTED = {"connected", "syncing", "active"}


def score_health(score: int) -> DnaAreaHealth:
    if score >= DNA_GAP_THRESHOLD:
        return "strong"
    if score >= 60:
        return "solid"
    return "gap"


def build_area_rows(gaps: Optional[dict[str, Any]]) -> list[DnaAreaRowResponse]:
    scores = (gaps or {}).get("health_scores") or {}
    rows: list[DnaAreaRowResponse] = []
    for key in DNA_AREA_ORDER:
        score = round(float(scores.get(key) or 0)) if scores else 0
        health = score_health(score)
        rows.append(
            DnaAreaRowResponse(
                key=key,
                label=DNA_AREA_LABELS[key],
                score=score,
                health=health,
                on_track=score >= DNA_GAP_THRESHOLD,
            )
        )
    return rows


def build_gap_rows(gaps: Optional[dict[str, Any]]) -> list[DnaGapRowResponse]:
    items = (gaps or {}).get("gaps") or []
    rows: list[DnaGapRowResponse] = []
    for g in items:
        score = int(g.get("score") or 0)
        rows.append(
            DnaGapRowResponse(
                dimension=str(g.get("dimension") or ""),
                label=str(g.get("label") or ""),
                score=score,
                weight_pct=int(g.get("weight_pct") or 0),
                potential_gain=int(g.get("potential_gain") or 0),
                missing=list(g.get("missing") or []),
                health=score_health(score),
            )
        )
    rows.sort(key=lambda r: (r.score, -r.potential_gain))
    return rows


def build_dna_summary(
    gaps: Optional[dict[str, Any]],
    readiness: Optional[dict[str, Any]],
) -> DnaSummaryResponse:
    areas = build_area_rows(gaps)
    gap_items = build_gap_rows(gaps)
    overall_pct = round(float((gaps or {}).get("overall") or (readiness or {}).get("dna_pct") or 0))
    on_track_count = sum(1 for a in areas if a.on_track)
    below = sorted(areas, key=lambda a: a.score)
    worst_area = next((a for a in below if a.score < DNA_GAP_THRESHOLD), None)
    if worst_area is None and below:
        worst_area = below[0]

    thresholds = (readiness or {}).get("thresholds") or {}

    return DnaSummaryResponse(
        overall_pct=overall_pct,
        remaining_gain=int((gaps or {}).get("remaining") or 0),
        gap_count=len(gap_items) or sum(1 for a in areas if not a.on_track),
        on_track_count=on_track_count,
        org_ready=bool((readiness or {}).get("ready")),
        has_published_course=bool((readiness or {}).get("has_published_course")),
        published_course_count=int((readiness or {}).get("published_course_count") or 0),
        dna_threshold=int(thresholds.get("dna_pct_min") or 80),
        has_gaps=bool(gaps),
        coach_tips=list((gaps or {}).get("coach_tips") or []),
        worst_area=worst_area,
    )


_SCORE_BANDS: list[tuple[str, int, int]] = [
    ("0–39", 0, 39),
    ("40–59", 40, 59),
    ("60–79", 60, 79),
    ("80–100", 80, 100),
]


def build_dna_health_distribution(areas: list[DnaAreaRowResponse]) -> list[DnaHealthBucket]:
    """Histogram of this org's DNA area scores (not cross-org)."""
    counts = {label: 0 for label, _, _ in _SCORE_BANDS}
    for area in areas:
        score = max(0, min(100, int(area.score or 0)))
        for label, lo, hi in _SCORE_BANDS:
            if lo <= score <= hi:
                counts[label] += 1
                break
    return [DnaHealthBucket(label=label, count=counts[label]) for label, _, _ in _SCORE_BANDS]


def build_peer_org_dna_distribution(overall_scores: list[int]) -> list[DnaHealthBucket]:
    """Bucket overall DNA % across orgs (platform / multi-org views)."""
    counts = {label: 0 for label, _, _ in _SCORE_BANDS}
    for raw in overall_scores:
        score = max(0, min(100, int(raw or 0)))
        for label, lo, hi in _SCORE_BANDS:
            if lo <= score <= hi:
                counts[label] += 1
                break
    return [DnaHealthBucket(label=label, count=counts[label]) for label, _, _ in _SCORE_BANDS]


_DURATION_BANDS: list[tuple[str, int, Optional[int]]] = [
    ("0–1d", 0, 1),
    ("2–7d", 2, 7),
    ("8–14d", 8, 14),
    ("15–30d", 15, 30),
    ("31d+", 31, None),
]


def _bucket_days(days: int) -> str:
    for label, lo, hi in _DURATION_BANDS:
        if hi is None:
            if days >= lo:
                return label
        elif lo <= days <= hi:
            return label
    return "31d+"


def build_onboarding_timing(
    *,
    current_org_days: Optional[int],
    current_org_completed: bool,
    current_org_status: str,
    completed_durations_days: list[int],
    scope: str = "current_org",
) -> OnboardingTimingResponse:
    counts = {label: 0 for label, _, _ in _DURATION_BANDS}
    for d in completed_durations_days:
        counts[_bucket_days(max(0, int(d)))] += 1
    sample = list(completed_durations_days)
    median: Optional[float] = None
    if sample:
        sample.sort()
        mid = len(sample) // 2
        if len(sample) % 2:
            median = float(sample[mid])
        else:
            median = round((sample[mid - 1] + sample[mid]) / 2.0, 1)
    return OnboardingTimingResponse(
        current_org_days=current_org_days,
        current_org_completed=current_org_completed,
        current_org_status=current_org_status,
        median_days=median,
        sample_size=len(sample),
        distribution=[
            OnboardingDurationBucket(label=label, count=counts[label])
            for label, _, _ in _DURATION_BANDS
        ],
        scope=scope,
    )


def _aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt


def _parse_iso(raw: Any) -> Optional[datetime]:
    if not raw or not isinstance(raw, str):
        return None
    try:
        return _aware(datetime.fromisoformat(raw.replace("Z", "+00:00")))
    except ValueError:
        return None


def build_onboarding_journey_and_team_setup(
    db: Session,
    organization_id: UUID,
    *,
    overall_pct: int,
    dna_threshold: int,
    dna_source: Optional[str] = None,
) -> tuple[OnboardingJourneyResponse, OnboardingTeamSetupResponse]:
    """Derive setup journey + team/integration checklist from live org data."""
    org = db.query(Organization).filter(Organization.id == organization_id).first()
    ob = (
        db.query(OrganizationOnboarding)
        .filter(OrganizationOnboarding.organization_id == organization_id)
        .order_by(OrganizationOnboarding.created_at.asc())
        .first()
    )
    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == organization_id).first()

    account_at = _aware((ob.created_at if ob else None) or (org.created_at if org else None))

    dna_at = _aware(dna.dna_built_at if dna else None) or _aware(dna.created_at if dna else None)
    dna_exists = dna is not None
    dna_started = dna_exists and (overall_pct > 0 or dna.dna_built_at is not None)
    dna_complete = dna_started and overall_pct >= dna_threshold

    reviewed_at: Optional[datetime] = None
    profiles = (
        db.query(Profile)
        .filter(Profile.organization_id == organization_id)
        .order_by(Profile.updated_at.desc())
        .limit(25)
        .all()
    )
    for p in profiles:
        od = p.onboarding_data if isinstance(p.onboarding_data, dict) else {}
        parsed = _parse_iso(od.get("dna_review_confirmed_at"))
        if parsed and (reviewed_at is None or parsed > reviewed_at):
            reviewed_at = parsed
    if reviewed_at is None and ob and ob.completed and ob.completed_at:
        reviewed_at = _aware(ob.completed_at)

    course = (
        db.query(HatchCourse)
        .filter(HatchCourse.organization_id == organization_id)
        .order_by(HatchCourse.updated_at.desc())
        .first()
    )
    published = (
        db.query(HatchCourse)
        .filter(
            HatchCourse.organization_id == organization_id,
            HatchCourse.status == "published",
        )
        .order_by(HatchCourse.published_at.desc().nullslast(), HatchCourse.updated_at.desc())
        .first()
    )

    course_generated_at = _aware(course.created_at if course else None)
    course_published_at = _aware(published.published_at if published else None) or (
        _aware(published.updated_at) if published else None
    )

    first_enroll_at = (
        db.query(func.min(HatchEnrollment.enrolled_at))
        .filter(HatchEnrollment.organization_id == organization_id)
        .scalar()
    )
    first_enroll_at = _aware(first_enroll_at)

    first_practice_at = (
        db.query(func.min(TrainingSession.started_at))
        .join(Profile, Profile.id == TrainingSession.user_id)
        .filter(Profile.organization_id == organization_id)
        .scalar()
    )
    first_practice_at = _aware(first_practice_at)

    raw_steps: list[OnboardingJourneyStep] = []

    raw_steps.append(
        OnboardingJourneyStep(
            id="account",
            label="Account created",
            status="completed" if account_at else "pending",
            completed_at=account_at,
            detail=None,
        )
    )

    if dna_complete:
        dna_status = "completed"
        dna_detail = f"{overall_pct}% health"
        if dna_source:
            dna_detail = f"{overall_pct}% · {dna_source}"
    elif dna_started or dna_exists:
        dna_status = "in_progress"
        dna_detail = f"{overall_pct}% health" if overall_pct > 0 else "In progress"
        if dna_source:
            dna_detail = f"{dna_detail} · {dna_source}"
    else:
        dna_status = "pending"
        dna_detail = "Not started"
    raw_steps.append(
        OnboardingJourneyStep(
            id="dna_uploaded",
            label="Company Information uploaded",
            status=dna_status,
            completed_at=dna_at if dna_complete else None,
            detail=dna_detail,
        )
    )

    raw_steps.append(
        OnboardingJourneyStep(
            id="dna_reviewed",
            label="DNA reviewed and confirmed",
            status="completed" if reviewed_at else "pending",
            completed_at=reviewed_at,
            detail="Confirmed" if reviewed_at else "Pending",
        )
    )

    raw_steps.append(
        OnboardingJourneyStep(
            id="course_generated",
            label="Course generated",
            status="completed" if course else "pending",
            completed_at=course_generated_at if course else None,
            detail=(
                (course.title[:80] if course and course.title else "Generated")
                if course
                else "Not started"
            ),
        )
    )

    if published:
        pub_status = "completed"
        pub_detail = "Published"
    elif course:
        pub_status = "in_progress"
        pub_detail = "Draft"
    else:
        pub_status = "pending"
        pub_detail = "Not started"
    raw_steps.append(
        OnboardingJourneyStep(
            id="course_published",
            label="Course published",
            status=pub_status,
            completed_at=course_published_at if published else None,
            detail=pub_detail,
        )
    )

    raw_steps.append(
        OnboardingJourneyStep(
            id="first_enrolled",
            label="First rep enrolled",
            status="completed" if first_enroll_at else "pending",
            completed_at=first_enroll_at,
            detail="Enrolled" if first_enroll_at else "No reps yet",
        )
    )

    raw_steps.append(
        OnboardingJourneyStep(
            id="first_practice",
            label="First practice session",
            status="completed" if first_practice_at else "pending",
            completed_at=first_practice_at,
            detail="Completed" if first_practice_at else "Not yet",
        )
    )

    current_id: Optional[str] = None
    steps: list[OnboardingJourneyStep] = []
    found_current = False
    for step in raw_steps:
        if step.status == "completed":
            steps.append(step)
            continue
        if not found_current:
            found_current = True
            current_id = step.id
            steps.append(
                OnboardingJourneyStep(
                    id=step.id,
                    label=step.label,
                    status="current" if step.status == "pending" else step.status,
                    completed_at=step.completed_at,
                    detail=step.detail,
                )
            )
        else:
            steps.append(
                OnboardingJourneyStep(
                    id=step.id,
                    label=step.label,
                    status="pending",
                    completed_at=None,
                    detail=step.detail,
                )
            )

    journey = OnboardingJourneyResponse(
        steps=steps,
        current_step_id=current_id,
        complete=all(s.status == "completed" for s in steps),
        started_at=account_at,
        ready_at=None,
        duration_days=None,
        dna_source=dna_source,
    )
    if journey.complete and account_at:
        lasts = [s.completed_at for s in steps if s.completed_at]
        if lasts:
            end = max(lasts)
            journey.ready_at = end
            journey.duration_days = max(0, int((end - account_at).total_seconds() // 86400))

    invites_sent = (
        db.query(func.count(TeamInvitation.id))
        .filter(TeamInvitation.organization_id == organization_id)
        .scalar()
        or 0
    )
    invites_accepted = (
        db.query(func.count(TeamInvitation.id))
        .filter(
            TeamInvitation.organization_id == organization_id,
            TeamInvitation.status == "accepted",
        )
        .scalar()
        or 0
    )

    enrollments = (
        db.query(HatchEnrollment).filter(HatchEnrollment.organization_id == organization_id).all()
    )
    enrolled_count = len(enrollments)
    active_count = sum(
        1 for e in enrollments if e.status in ("in_progress", "completed", "graduated")
    )
    enrollment_ids = [e.id for e in enrollments]

    reps_started = 0
    reps_completed_module = 0
    if enrollment_ids:
        started_rows = (
            db.query(HatchModuleProgress.enrollment_id)
            .filter(
                HatchModuleProgress.enrollment_id.in_(enrollment_ids),
                HatchModuleProgress.status.in_(("in_progress", "completed")),
            )
            .distinct()
            .all()
        )
        reps_started = len(started_rows)
        completed_rows = (
            db.query(HatchModuleProgress.enrollment_id)
            .filter(
                HatchModuleProgress.enrollment_id.in_(enrollment_ids),
                HatchModuleProgress.status == "completed",
            )
            .distinct()
            .all()
        )
        reps_completed_module = len(completed_rows)

    if published:
        course_status = "published"
        course_title = published.title
    elif course:
        course_status = "draft"
        course_title = course.title
    else:
        course_status = "none"
        course_title = None

    crm_rows = (
        db.query(CRMConnection)
        .filter(
            CRMConnection.organization_id == organization_id,
            CRMConnection.status.in_(tuple(_CRM_CONNECTED)),
        )
        .all()
    )
    ws_rows = (
        db.query(WorkspaceConnection)
        .filter(
            WorkspaceConnection.organization_id == organization_id,
            WorkspaceConnection.status.in_(tuple(_WS_CONNECTED)),
        )
        .all()
    )

    team_setup = OnboardingTeamSetupResponse(
        invites_sent=int(invites_sent),
        invites_accepted=int(invites_accepted),
        enrolled_count=enrolled_count,
        active_count=active_count,
        reps_started=reps_started,
        reps_completed_module=reps_completed_module,
        course_status=course_status,
        course_title=course_title,
        connected_crms=len(crm_rows),
        crm_providers=[str(c.provider) for c in crm_rows],
        connected_workspaces=len(ws_rows),
        workspace_providers=[str(c.provider) for c in ws_rows],
        domain_verified=None,
    )

    return journey, team_setup

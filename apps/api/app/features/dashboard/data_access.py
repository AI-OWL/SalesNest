"""Org-scoped data loaders for hero-chart metrics (no LLM)."""

from __future__ import annotations

import logging
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import and_, func, or_
from sqlalchemy.orm import Session

from app.features.auth.role_model import LEGACY_REP_ROLES
from app.models.company_dna import CompanyDna
from app.models.deal_feed import FeedPost
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.owner_portfolio import OwnerStoreKpi
from app.models.profiles import Profile
from app.models.pulse import StorePulseItem
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .types import DateRange

logger = logging.getLogger(__name__)

_REP_ROLES = tuple(LEGACY_REP_ROLES)


def _rep_role_filter():
    return func.lower(Profile.role).in_(_REP_ROLES)


@dataclass
class CrmDealRow:
    deal_id: str
    outcome: str  # won / lost / open
    amount: Optional[float]
    close_date: Optional[date]


@dataclass
class NewHireRow:
    user_id: UUID
    hire_date: date
    ramp_weeks: Optional[float]
    in_progress: bool
    team_id: Optional[str] = None
    tenure_band: str = "0-30d"


def _aware(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _as_date(dt: Optional[datetime | date]) -> Optional[date]:
    if dt is None:
        return None
    if isinstance(dt, datetime):
        return _aware(dt).date()  # type: ignore[union-attr]
    return dt


def count_active_reps(db: Session, org_id: UUID) -> int:
    return int(
        db.query(func.count(Profile.id))
        .filter(Profile.organization_id == org_id, _rep_role_filter())
        .scalar()
        or 0
    )


def get_active_rep_ids(db: Session, org_id: UUID) -> list[UUID]:
    rows = db.query(Profile.id).filter(Profile.organization_id == org_id, _rep_role_filter()).all()
    return [r[0] for r in rows]


def get_active_rep_count(db: Session, org_id: UUID, window: DateRange) -> int:
    """Reps active in the org during the window (created on/before window end)."""
    return int(
        db.query(func.count(Profile.id))
        .filter(
            Profile.organization_id == org_id,
            _rep_role_filter(),
            Profile.created_at <= window.end_dt,
        )
        .scalar()
        or 0
    )


def _crm_snapshot(db: Session, org_id: UUID) -> dict[str, Any]:
    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
    if not dna or not isinstance(dna.ai_insights, dict):
        return {}
    crm = dna.ai_insights.get("crm_enrichment")
    return crm if isinstance(crm, dict) else {}


def get_crm_deals(
    db: Session,
    org_id: UUID,
    window: DateRange,
    *,
    status: Optional[str] = None,
) -> list[CrmDealRow]:
    """
    Prefer deal samples stored in the CRM enrichment snapshot.
    Falls back to an empty list when no CRM data is available (never invents deals).
    """
    crm = _crm_snapshot(db, org_id)
    samples = crm.get("deals_sample") or crm.get("deals") or []
    if not isinstance(samples, list):
        samples = []

    out: list[CrmDealRow] = []
    for raw in samples:
        if not isinstance(raw, dict):
            continue
        outcome = str(raw.get("outcome") or raw.get("status") or "open").lower()
        if outcome in {"closedwon", "closed_won", "closed-won"}:
            outcome = "won"
        elif outcome in {"closedlost", "closed_lost", "closed-lost"}:
            outcome = "lost"
        if status and outcome != status:
            continue
        close_raw = raw.get("close_date") or raw.get("closedate") or raw.get("closeDate")
        close_d: Optional[date] = None
        if isinstance(close_raw, date) and not isinstance(close_raw, datetime):
            close_d = close_raw
        elif isinstance(close_raw, str) and close_raw.strip():
            try:
                close_d = date.fromisoformat(close_raw[:10])
            except ValueError:
                close_d = None
        if close_d is None:
            close_d = window.end
        if close_d < window.start or close_d > window.end:
            continue
        amount = raw.get("amount")
        try:
            amount_f = float(amount) if amount is not None else None
        except (TypeError, ValueError):
            amount_f = None
        out.append(
            CrmDealRow(
                deal_id=str(raw.get("deal_id") or raw.get("id") or len(out)),
                outcome=outcome,
                amount=amount_f,
                close_date=close_d,
            )
        )

    # Aggregate-only enrichment: attribute won/lost counts to window end.
    if not out:
        won = int(crm.get("won_deals_count") or 0)
        lost = int(crm.get("lost_deals_count") or 0)
        win_rate = crm.get("win_rate")
        if not won and not lost and win_rate is not None:
            try:
                rate = float(win_rate)
                if rate > 1:
                    rate = rate / 100.0
                analyzed = int(crm.get("deals_analyzed") or 40)
                won = max(0, int(round(analyzed * rate)))
                lost = max(0, analyzed - won)
            except (TypeError, ValueError):
                pass
        if status == "won":
            lost = 0
        if won or lost:
            for i in range(won):
                out.append(
                    CrmDealRow(
                        deal_id=f"won-{i}",
                        outcome="won",
                        amount=None,
                        close_date=window.end,
                    )
                )
            if status != "won":
                for i in range(lost):
                    out.append(
                        CrmDealRow(
                            deal_id=f"lost-{i}",
                            outcome="lost",
                            amount=None,
                            close_date=window.end,
                        )
                    )
    return out


def get_owner_close_rate_pct(db: Session, org_id: UUID) -> Optional[float]:
    kpi = db.query(OwnerStoreKpi).filter(OwnerStoreKpi.organization_id == org_id).first()
    if kpi and kpi.lead_to_sale_pct is not None:
        return float(kpi.lead_to_sale_pct)
    return None


def get_deal_size_avg(db: Session, org_id: UUID) -> Optional[float]:
    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
    if dna and dna.deal_size_avg is not None:
        return float(dna.deal_size_avg)
    return None


def tenure_band_for(hire_date: date, as_of: date) -> str:
    days = max(0, (as_of - hire_date).days)
    if days <= 30:
        return "0-30d"
    if days <= 90:
        return "31-90d"
    if days <= 180:
        return "91-180d"
    return "180d+"


def get_new_hires(
    db: Session,
    org_id: UUID,
    window: DateRange,
    *,
    include_in_progress: bool = True,
) -> list[NewHireRow]:
    """
    New hires = salesreps with enrollments whose hire proxy (enrolled_at / profile.created_at)
    falls on or before the window end. Ramp weeks = enrolled → graduated.
    In-progress (not graduated) are flagged and excluded from historical averages by compute.
    """
    enrollments = (
        db.query(HatchEnrollment, Profile)
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            _rep_role_filter(),
        )
        .all()
    )
    rows: list[NewHireRow] = []
    for enrollment, profile in enrollments:
        hire_dt = _aware(enrollment.enrolled_at) or _aware(profile.created_at)
        hire_d = _as_date(hire_dt)
        if hire_d is None or hire_d > window.end:
            continue
        graduated = _as_date(_aware(enrollment.graduated_at))
        in_progress = graduated is None
        if in_progress and not include_in_progress:
            continue
        ramp_weeks: Optional[float] = None
        if graduated is not None and hire_d is not None:
            ramp_weeks = max(0.0, (graduated - hire_d).days / 7.0)
        rows.append(
            NewHireRow(
                user_id=profile.id,
                hire_date=hire_d,
                ramp_weeks=ramp_weeks,
                in_progress=in_progress,
                team_id=str(org_id),
                tenure_band=tenure_band_for(hire_d, window.end),
            )
        )
    return rows


def count_reps_in_active_ramp_window(db: Session, org_id: UUID) -> int:
    """Reps enrolled but not yet graduated (active ramp)."""
    return int(
        db.query(func.count(HatchEnrollment.id))
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            _rep_role_filter(),
            HatchEnrollment.graduated_at.is_(None),
            HatchEnrollment.status.in_(["enrolled", "in_progress", "completed"]),
        )
        .scalar()
        or 0
    )


@dataclass
class PracticeSessionCount:
    user_id: UUID
    session_date: date
    tenure_band: str = "0-30d"


def get_practice_session_counts(
    db: Session,
    org_id: UUID,
    window: DateRange,
) -> list[PracticeSessionCount]:
    rep_ids = get_active_rep_ids(db, org_id)
    if not rep_ids:
        return []
    profiles = {p.id: p for p in db.query(Profile).filter(Profile.id.in_(rep_ids)).all()}
    sessions = (
        db.query(TrainingSession)
        .filter(
            TrainingSession.user_id.in_(rep_ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .all()
    )
    out: list[PracticeSessionCount] = []
    for s in sessions:
        d = _as_date(_aware(s.created_at))
        if d is None:
            continue
        profile = profiles.get(s.user_id)
        hire = _as_date(_aware(profile.created_at) if profile else None) or d
        out.append(
            PracticeSessionCount(
                user_id=s.user_id,
                session_date=d,
                tenure_band=tenure_band_for(hire, window.end),
            )
        )

    progress_rows = (
        db.query(HatchModuleProgress, HatchEnrollment, Profile)
        .join(HatchEnrollment, HatchEnrollment.id == HatchModuleProgress.enrollment_id)
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            _rep_role_filter(),
            or_(
                and_(
                    HatchModuleProgress.completed_at.isnot(None),
                    HatchModuleProgress.completed_at >= window.start_dt,
                    HatchModuleProgress.completed_at <= window.end_dt,
                ),
                and_(
                    HatchModuleProgress.updated_at.isnot(None),
                    HatchModuleProgress.updated_at >= window.start_dt,
                    HatchModuleProgress.updated_at <= window.end_dt,
                ),
            ),
        )
        .all()
    )
    for progress, enrollment, profile in progress_rows:
        d = _as_date(
            _aware(progress.completed_at)
            or _aware(progress.started_at)
            or _aware(progress.updated_at)
        )
        if d is None or d < window.start or d > window.end:
            continue
        hire = _as_date(_aware(enrollment.enrolled_at) or _aware(profile.created_at)) or d
        out.append(
            PracticeSessionCount(
                user_id=profile.id,
                session_date=d,
                tenure_band=tenure_band_for(hire, window.end),
            )
        )
    return out


@dataclass
class PracticeScoreRow:
    user_id: UUID
    score_date: date
    overall_skill: float
    tenure_band: str = "0-30d"


def get_practice_scores(
    db: Session,
    org_id: UUID,
    window: DateRange,
    *,
    dimension: str = "overall_skill",
) -> list[PracticeScoreRow]:
    """Track A skill scores only (SessionScore.overall_score) — never Track B."""
    del dimension  # reserved for future skill dimensions
    rep_ids = get_active_rep_ids(db, org_id)
    if not rep_ids:
        return []
    profiles = {p.id: p for p in db.query(Profile).filter(Profile.id.in_(rep_ids)).all()}
    rows = (
        db.query(SessionScore, TrainingSession)
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id.in_(rep_ids),
            SessionScore.created_at >= window.start_dt,
            SessionScore.created_at <= window.end_dt,
            SessionScore.overall_score.isnot(None),
        )
        .all()
    )
    out: list[PracticeScoreRow] = []
    for score, session in rows:
        d = _as_date(_aware(score.created_at) or _aware(session.created_at))
        if d is None:
            continue
        profile = profiles.get(session.user_id)
        hire = _as_date(_aware(profile.created_at) if profile else None) or d
        out.append(
            PracticeScoreRow(
                user_id=session.user_id,
                score_date=d,
                overall_skill=float(score.overall_score),
                tenure_band=tenure_band_for(hire, window.end),
            )
        )
    return out


@dataclass
class DealershipEvent:
    event_date: date
    label: str
    source: str


def get_dealership_events(db: Session, org_id: UUID, window: DateRange) -> list[DealershipEvent]:
    events: list[DealershipEvent] = []

    posts = (
        db.query(FeedPost)
        .filter(
            FeedPost.dealership_id == org_id,
            FeedPost.is_deleted.is_(False),
            FeedPost.published_at.isnot(None),
            FeedPost.published_at >= window.start_dt,
            FeedPost.published_at <= window.end_dt,
        )
        .order_by(FeedPost.published_at.asc())
        .limit(50)
        .all()
    )
    for post in posts:
        d = _as_date(_aware(post.published_at))
        if d is None:
            continue
        text = (post.sanitized_text or post.raw_text or "").strip()
        if not text:
            continue
        label = text.split("\n", 1)[0][:80]
        events.append(DealershipEvent(event_date=d, label=label, source="deal_feed"))

    pulses = (
        db.query(StorePulseItem)
        .filter(
            StorePulseItem.dealership_id == org_id,
            StorePulseItem.removed_at.is_(None),
            StorePulseItem.computed_at >= window.start_dt,
            StorePulseItem.computed_at <= window.end_dt,
        )
        .order_by(StorePulseItem.computed_at.asc())
        .limit(50)
        .all()
    )
    for pulse in pulses:
        d = _as_date(_aware(pulse.computed_at))
        if d is None:
            continue
        headline = (pulse.headline or "").strip()
        if headline:
            events.append(DealershipEvent(event_date=d, label=headline[:80], source="store_pulse"))

    dna = db.query(CompanyDna).filter(CompanyDna.organization_id == org_id).first()
    if dna:
        for ts, label in (
            (_aware(dna.dna_built_at), "Company Information rebuilt"),
            (_aware(dna.updated_at), "Company Information updated"),
        ):
            d = _as_date(ts)
            if d and window.start <= d <= window.end:
                events.append(
                    DealershipEvent(event_date=d, label=label, source="company_information")
                )

    return events


def trailing_practice_baseline(
    db: Session,
    org_id: UUID,
    as_of: date,
    *,
    trailing_days: int,
) -> float:
    """Org average sessions/rep/week over the trailing window."""
    start = as_of - timedelta(days=trailing_days - 1)
    window = DateRange(start=start, end=as_of)
    counts = get_practice_session_counts(db, org_id, window)
    rep_count = max(1, get_active_rep_count(db, org_id, window))
    weeks = max(1.0, trailing_days / 7.0)
    return len(counts) / rep_count / weeks

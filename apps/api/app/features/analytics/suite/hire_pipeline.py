"""Hire-to-ready stage derivation from enrollments + module progress (deterministic)."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime, timezone
from typing import Optional
from uuid import UUID

from sqlalchemy import func
from sqlalchemy.orm import Session

from app.features.auth.role_model import LEGACY_REP_ROLES
from app.features.dashboard.types import DateRange
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

_REP_ROLES = tuple(LEGACY_REP_ROLES)
PERFORMING_SCORE_THRESHOLD = 70.0
RAMP_BENCHMARK_WEEKS = 6.0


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


@dataclass
class HireProgressRow:
    user_id: UUID
    name: str
    hire_date: date
    hatch_started: bool
    modules_pct: float
    capstone_attempts: int
    certified: bool
    performing_at_target: bool
    dropped: bool
    weeks_elapsed: float
    in_progress: bool


def _display_name(profile: Profile) -> str:
    full = (getattr(profile, "full_name", None) or "").strip()
    if full:
        return full
    first = (getattr(profile, "first_name", None) or "").strip()
    last = (getattr(profile, "last_name", None) or "").strip()
    joined = f"{first} {last}".strip()
    if joined:
        return joined
    return (getattr(profile, "email", None) or "Rep").strip() or "Rep"


def load_hire_progress(
    db: Session,
    org_id: UUID,
    window: DateRange,
    *,
    hired_in_window_only: bool = True,
) -> list[HireProgressRow]:
    """
    One row per unique salesrep with an enrollment whose hire proxy falls in scope.
    Stages are derived only from real enrollment / progress / score rows.
    """
    enrollments = (
        db.query(HatchEnrollment, Profile)
        .join(Profile, Profile.id == HatchEnrollment.user_id)
        .filter(
            HatchEnrollment.organization_id == org_id,
            func.lower(Profile.role).in_(_REP_ROLES),
        )
        .all()
    )
    if not enrollments:
        return []

    # Prefer earliest enrollment per user for hire date.
    by_user: dict[UUID, tuple[HatchEnrollment, Profile]] = {}
    for enrollment, profile in enrollments:
        hire_dt = _aware(enrollment.enrolled_at) or _aware(profile.created_at)
        hire_d = _as_date(hire_dt)
        if hire_d is None or hire_d > window.end:
            continue
        if hired_in_window_only and hire_d < window.start:
            continue
        existing = by_user.get(profile.id)
        if existing is None:
            by_user[profile.id] = (enrollment, profile)
            continue
        prev_hire = _as_date(_aware(existing[0].enrolled_at) or _aware(existing[1].created_at))
        if prev_hire is None or hire_d < prev_hire:
            by_user[profile.id] = (enrollment, profile)

    if not by_user:
        return []

    user_ids = list(by_user.keys())
    enrollment_ids = [e.id for e, _ in by_user.values()]

    progress_rows = (
        db.query(HatchModuleProgress)
        .filter(HatchModuleProgress.enrollment_id.in_(enrollment_ids))
        .all()
    )
    progress_by_enrollment: dict[UUID, list[HatchModuleProgress]] = {}
    for row in progress_rows:
        progress_by_enrollment.setdefault(row.enrollment_id, []).append(row)

    # Post-hire scored practice for "performing at target"
    score_rows = (
        db.query(TrainingSession.user_id, SessionScore.overall_score, SessionScore.created_at)
        .join(SessionScore, SessionScore.session_id == TrainingSession.id)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            SessionScore.overall_score.isnot(None),
        )
        .all()
    )
    best_after_hire: dict[UUID, float] = {}
    for uid, score, created in score_rows:
        hire_d = _as_date(_aware(by_user[uid][0].enrolled_at) or _aware(by_user[uid][1].created_at))
        created_d = _as_date(_aware(created))
        if hire_d is None or created_d is None or created_d < hire_d:
            continue
        val = float(score)
        prev = best_after_hire.get(uid)
        if prev is None or val > prev:
            best_after_hire[uid] = val

    out: list[HireProgressRow] = []
    for uid, (enrollment, profile) in by_user.items():
        hire_d = _as_date(_aware(enrollment.enrolled_at) or _aware(profile.created_at))
        if hire_d is None:
            continue
        modules = progress_by_enrollment.get(enrollment.id, [])
        total = len(modules)
        completed = sum(1 for m in modules if (m.status or "").lower() == "completed")
        modules_pct = (completed / total) if total else 0.0
        if total == 0 and enrollment.status in ("completed", "graduated"):
            modules_pct = 1.0

        hatch_started = bool(
            enrollment.started_at
            or enrollment.status in ("in_progress", "completed", "graduated")
            or any((m.status or "").lower() != "not_started" for m in modules)
        )
        capstone_attempts = sum(
            int(m.milestone_call_attempts or 0) + int(m.assessment_quiz_attempts or 0)
            for m in modules
        )
        certified = bool(
            enrollment.graduated_at or (enrollment.status or "").lower() == "graduated"
        )
        performing = certified and best_after_hire.get(uid, 0.0) >= PERFORMING_SCORE_THRESHOLD
        # No churned_before_certification column — only count explicit inactive statuses.
        dropped = (enrollment.status or "").lower() in {"churned", "churned_before_certification"}

        weeks_elapsed = max(0.0, (window.end - hire_d).days / 7.0)
        out.append(
            HireProgressRow(
                user_id=uid,
                name=_display_name(profile),
                hire_date=hire_d,
                hatch_started=hatch_started,
                modules_pct=modules_pct,
                capstone_attempts=capstone_attempts,
                certified=certified,
                performing_at_target=performing,
                dropped=dropped,
                weeks_elapsed=weeks_elapsed,
                in_progress=not certified,
            )
        )
    return out


FUNNEL_STAGES = [
    ("new_hire", "New hire"),
    ("hatch_started", "Hatch started"),
    ("modules_50pct", "Modules 50%+"),
    ("capstone_attempted", "Capstone attempted"),
    ("certified", "Certified / live-ready"),
    ("performing_at_target", "Performing at target"),
]


def stage_counts(hires: list[HireProgressRow]) -> dict[str, int]:
    return {
        "new_hire": len(hires),
        "hatch_started": sum(1 for h in hires if h.hatch_started),
        "modules_50pct": sum(1 for h in hires if h.modules_pct >= 0.5),
        "capstone_attempted": sum(1 for h in hires if h.capstone_attempts > 0),
        "certified": sum(1 for h in hires if h.certified),
        "performing_at_target": sum(1 for h in hires if h.performing_at_target),
    }


def stage_conversions(counts: dict[str, int]) -> list[tuple[str, str, Optional[float]]]:
    keys = [k for k, _ in FUNNEL_STAGES]
    out: list[tuple[str, str, Optional[float]]] = []
    for i in range(len(keys) - 1):
        a, b = keys[i], keys[i + 1]
        denom = counts.get(a, 0)
        numer = counts.get(b, 0)
        pct = round((numer / denom) * 100.0, 1) if denom > 0 else None
        out.append((a, b, pct))
    return out

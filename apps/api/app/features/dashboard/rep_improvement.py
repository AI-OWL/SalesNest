"""Per-rep training improvement time series (skill + practice activity)."""

from __future__ import annotations

from collections import defaultdict
from datetime import date, timedelta
from typing import Any, Optional
from uuid import UUID

from sqlalchemy import cast, func
from sqlalchemy.orm import Session
from sqlalchemy.types import Date

from app.features.auth.role_model import LEGACY_REP_ROLES
from app.models.hatch_enrollments import HatchEnrollment
from app.models.hatch_module_progress import HatchModuleProgress
from app.models.profiles import Profile
from app.models.session_scores import SessionScore
from app.models.training_sessions import TrainingSession

from .bucketing import choose_bucket_granularity, iter_bucket_starts, mean, week_start
from .service import resolve_window
from .types import DateRange

MAX_SELECTED_REPS = 8
_REP_ROLES = tuple(LEGACY_REP_ROLES)

IMPROVEMENT_METRICS = {
    "readiness": {
        "label": "Skill score",
        "unit": "index",
        "description": "Average practice skill score (Track A)",
    },
    "practice": {
        "label": "Practice volume",
        "unit": "count",
        "description": "Practice sessions completed",
    },
    "completion": {
        "label": "Module progress",
        "unit": "percent",
        "description": "Course completion momentum",
    },
}


def list_org_reps(db: Session, org_id: UUID) -> list[dict[str, Any]]:
    rows = (
        db.query(Profile, HatchEnrollment)
        .outerjoin(
            HatchEnrollment,
            (HatchEnrollment.user_id == Profile.id) & (HatchEnrollment.organization_id == org_id),
        )
        .filter(
            Profile.organization_id == org_id,
            func.lower(Profile.role).in_(_REP_ROLES),
        )
        .order_by(Profile.full_name.asc().nullslast(), Profile.email.asc())
        .all()
    )
    # Deduplicate profiles (multiple enrollments)
    by_id: dict[UUID, dict[str, Any]] = {}
    for profile, enrollment in rows:
        if profile.id in by_id:
            continue
        name = (profile.full_name or "").strip() or (profile.email or "Rep").split("@")[0]
        by_id[profile.id] = {
            "user_id": str(profile.id),
            "full_name": name,
            "email": profile.email,
            "progress_percent": None,
            "initials": _initials(name),
            "status": enrollment.status if enrollment else None,
        }
    return list(by_id.values())


def _initials(name: str) -> str:
    parts = [p for p in name.replace(".", " ").split() if p]
    if not parts:
        return "?"
    if len(parts) == 1:
        return parts[0][:2].upper()
    return (parts[0][0] + parts[-1][0]).upper()


def _bucket_key(d: date, gran: str) -> date:
    return d if gran == "day" else week_start(d)


def _readiness_series(
    db: Session,
    user_id: UUID,
    window: DateRange,
    gran: str,
) -> list[dict[str, Any]]:
    rows = (
        db.query(SessionScore, TrainingSession)
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id == user_id,
            SessionScore.overall_score.isnot(None),
            SessionScore.created_at >= window.start_dt,
            SessionScore.created_at <= window.end_dt,
        )
        .all()
    )
    buckets: dict[date, list[float]] = defaultdict(list)
    for score, session in rows:
        ts = score.created_at or session.created_at
        if ts is None:
            continue
        d = ts.date() if hasattr(ts, "date") else ts
        if d < window.start or d > window.end:
            continue
        buckets[_bucket_key(d, gran)].append(float(score.overall_score))

    points = []
    for start in iter_bucket_starts(window, by=gran):
        vals = buckets.get(start, [])
        points.append(
            {
                "date": start.isoformat(),
                "raw_value": round(mean(vals), 1) if vals else None,
                "sample_size": len(vals),
            }
        )
    return points


def _practice_series(
    db: Session,
    user_id: UUID,
    window: DateRange,
    gran: str,
) -> list[dict[str, Any]]:
    day_col = cast(TrainingSession.created_at, Date)
    rows = (
        db.query(day_col.label("day"), func.count(TrainingSession.id))
        .filter(
            TrainingSession.user_id == user_id,
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .group_by(day_col)
        .all()
    )
    buckets: dict[date, int] = defaultdict(int)
    for day, cnt in rows:
        if day is None:
            continue
        d = day if isinstance(day, date) else date.fromisoformat(str(day)[:10])
        buckets[_bucket_key(d, gran)] += int(cnt or 0)

    points = []
    for start in iter_bucket_starts(window, by=gran):
        n = buckets.get(start, 0)
        points.append(
            {
                "date": start.isoformat(),
                "raw_value": float(n) if n else None,
                "sample_size": n,
            }
        )
    return points


def _completion_series(
    db: Session,
    org_id: UUID,
    user_id: UUID,
    window: DateRange,
    gran: str,
) -> list[dict[str, Any]]:
    """Cumulative module completion % within the window (0–100)."""
    enrollment = (
        db.query(HatchEnrollment)
        .filter(
            HatchEnrollment.organization_id == org_id,
            HatchEnrollment.user_id == user_id,
        )
        .order_by(HatchEnrollment.enrolled_at.desc())
        .first()
    )
    if not enrollment:
        return [
            {"date": d.isoformat(), "raw_value": None, "sample_size": 0}
            for d in iter_bucket_starts(window, by=gran)
        ]

    progress_rows = (
        db.query(HatchModuleProgress)
        .filter(HatchModuleProgress.enrollment_id == enrollment.id)
        .all()
    )
    total_modules = max(1, len(progress_rows)) if progress_rows else 1
    completions: list[tuple[date, float]] = []
    for p in progress_rows:
        if p.completed_at is None:
            continue
        d = p.completed_at.date()
        if d < window.start or d > window.end:
            continue
        completions.append((d, 1.0))

    # Also use enrollment.progress_percent as end-state anchor when no module timestamps
    points = []
    cumulative = 0.0
    # Count modules completed before window
    for p in progress_rows:
        if p.completed_at is None:
            continue
        d = p.completed_at.date()
        if d < window.start:
            cumulative += 1.0

    by_day: dict[date, int] = defaultdict(int)
    for d, _ in completions:
        by_day[d] += 1

    for start in iter_bucket_starts(window, by=gran):
        # Sum completions in this bucket
        if gran == "day":
            cumulative += by_day.get(start, 0)
            sample = by_day.get(start, 0)
        else:
            sample = 0
            cursor = start
            while cursor < start + timedelta(days=7) and cursor <= window.end:
                n = by_day.get(cursor, 0)
                cumulative += n
                sample += n
                cursor += timedelta(days=1)
        pct = min(100.0, round((cumulative / total_modules) * 100.0, 1))
        points.append(
            {
                "date": start.isoformat(),
                "raw_value": pct if sample > 0 or cumulative > 0 else None,
                "sample_size": sample if sample else (1 if cumulative > 0 else 0),
            }
        )
    # Forward-fill cumulative progress so the line reads as improvement over time
    last: Optional[float] = None
    for p in points:
        if p["raw_value"] is not None:
            last = p["raw_value"]
        elif last is not None:
            p["raw_value"] = last
            p["sample_size"] = max(1, int(p["sample_size"] or 0))
    return points


def _series_for_user(
    db: Session,
    org_id: UUID,
    user_id: UUID,
    metric: str,
    window: DateRange,
) -> list[dict[str, Any]]:
    gran = choose_bucket_granularity(window)
    if metric == "practice":
        return _practice_series(db, user_id, window, gran)
    if metric == "completion":
        return _completion_series(db, org_id, user_id, window, gran)
    return _readiness_series(db, user_id, window, gran)


def _delta_pct(points: list[dict[str, Any]]) -> Optional[float]:
    vals = [p["raw_value"] for p in points if p.get("raw_value") is not None]
    if len(vals) < 2:
        return None
    first, last = float(vals[0]), float(vals[-1])
    if abs(first) < 1e-9:
        return None
    return round(((last - first) / abs(first)) * 100.0, 1)


def build_rep_improvement(
    db: Session,
    org_id: UUID,
    *,
    user_ids: Optional[list[UUID]] = None,
    time_window: str = "90d",
    metric: str = "readiness",
    custom_start: Optional[date] = None,
    custom_end: Optional[date] = None,
) -> dict[str, Any]:
    if metric not in IMPROVEMENT_METRICS:
        metric = "readiness"

    window = resolve_window(time_window, custom_start=custom_start, custom_end=custom_end)
    all_reps = list_org_reps(db, org_id)

    selected_ids: list[UUID] = []
    if user_ids:
        allowed = {UUID(r["user_id"]) for r in all_reps}
        for uid in user_ids:
            if uid in allowed and uid not in selected_ids:
                selected_ids.append(uid)
            if len(selected_ids) >= MAX_SELECTED_REPS:
                break

    # Default: top improving / most active reps (up to 4) by recent session count
    if not selected_ids:
        selected_ids = _default_rep_ids(db, org_id, all_reps, window, limit=4)

    rep_meta = {UUID(r["user_id"]): r for r in all_reps}
    series_out: list[dict[str, Any]] = []
    any_data = False

    for uid in selected_ids:
        meta = rep_meta.get(uid)
        if not meta:
            continue
        points = _series_for_user(db, org_id, uid, metric, window)
        if any(p.get("sample_size", 0) > 0 for p in points):
            any_data = True
        vals = [p["raw_value"] for p in points if p.get("raw_value") is not None]
        current = float(vals[-1]) if vals else None
        series_out.append(
            {
                "user_id": str(uid),
                "label": meta["full_name"],
                "initials": meta["initials"],
                "email": meta.get("email"),
                "current_value": current,
                "delta_vs_start": _delta_pct(points),
                "points": points,
            }
        )

    metric_meta = IMPROVEMENT_METRICS[metric]
    return {
        "metric": metric,
        "metric_label": metric_meta["label"],
        "unit": metric_meta["unit"],
        "window": {"start": window.start.isoformat(), "end": window.end.isoformat()},
        "time_window": time_window,
        "selected_user_ids": [str(u) for u in selected_ids],
        "series": series_out,
        "reps": all_reps,
        "insufficient_data": not any_data,
        "insufficient_data_message": (
            "Not enough training activity yet — pick reps who have practiced, or check back after sessions land."
            if not any_data
            else None
        ),
        "available_metrics": [
            {"key": k, "label": v["label"], "unit": v["unit"], "description": v["description"]}
            for k, v in IMPROVEMENT_METRICS.items()
        ],
    }


def _default_rep_ids(
    db: Session,
    org_id: UUID,
    all_reps: list[dict[str, Any]],
    window: DateRange,
    *,
    limit: int,
) -> list[UUID]:
    if not all_reps:
        return []
    ids = [UUID(r["user_id"]) for r in all_reps]
    counts = (
        db.query(TrainingSession.user_id, func.count(TrainingSession.id))
        .filter(
            TrainingSession.user_id.in_(ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .group_by(TrainingSession.user_id)
        .all()
    )
    ranked = sorted(counts, key=lambda r: int(r[1] or 0), reverse=True)
    picked = [uid for uid, _ in ranked[:limit]]
    if len(picked) < limit:
        for r in all_reps:
            uid = UUID(r["user_id"])
            if uid not in picked:
                picked.append(uid)
            if len(picked) >= limit:
                break
    return picked[:limit]

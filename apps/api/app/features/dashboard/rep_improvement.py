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


def _empty_points(window: DateRange, gran: str) -> list[dict[str, Any]]:
    return [
        {"date": start.isoformat(), "raw_value": None, "sample_size": 0}
        for start in iter_bucket_starts(window, by=gran)
    ]


def _points_from_score_buckets(
    buckets: dict[date, list[float]],
    window: DateRange,
    gran: str,
) -> list[dict[str, Any]]:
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


def _points_from_count_buckets(
    buckets: dict[date, int],
    window: DateRange,
    gran: str,
) -> list[dict[str, Any]]:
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


def _readiness_series_batch(
    db: Session,
    user_ids: list[UUID],
    window: DateRange,
    gran: str,
) -> dict[UUID, list[dict[str, Any]]]:
    if not user_ids:
        return {}
    rows = (
        db.query(
            TrainingSession.user_id,
            SessionScore.overall_score,
            SessionScore.created_at,
            TrainingSession.created_at,
        )
        .join(TrainingSession, TrainingSession.id == SessionScore.session_id)
        .filter(
            TrainingSession.user_id.in_(user_ids),
            SessionScore.overall_score.isnot(None),
            SessionScore.created_at >= window.start_dt,
            SessionScore.created_at <= window.end_dt,
        )
        .all()
    )
    by_user: dict[UUID, dict[date, list[float]]] = defaultdict(lambda: defaultdict(list))
    for user_id, overall_score, score_created, session_created in rows:
        ts = score_created or session_created
        if ts is None:
            continue
        d = ts.date() if hasattr(ts, "date") else ts
        if d < window.start or d > window.end:
            continue
        by_user[user_id][_bucket_key(d, gran)].append(float(overall_score))

    return {uid: _points_from_score_buckets(by_user.get(uid, {}), window, gran) for uid in user_ids}


def _practice_series_batch(
    db: Session,
    user_ids: list[UUID],
    window: DateRange,
    gran: str,
) -> dict[UUID, list[dict[str, Any]]]:
    if not user_ids:
        return {}
    day_col = cast(TrainingSession.created_at, Date)
    rows = (
        db.query(TrainingSession.user_id, day_col.label("day"), func.count(TrainingSession.id))
        .filter(
            TrainingSession.user_id.in_(user_ids),
            TrainingSession.created_at >= window.start_dt,
            TrainingSession.created_at <= window.end_dt,
        )
        .group_by(TrainingSession.user_id, day_col)
        .all()
    )
    by_user: dict[UUID, dict[date, int]] = defaultdict(lambda: defaultdict(int))
    for user_id, day, cnt in rows:
        if day is None:
            continue
        d = day if isinstance(day, date) else date.fromisoformat(str(day)[:10])
        by_user[user_id][_bucket_key(d, gran)] += int(cnt or 0)

    return {uid: _points_from_count_buckets(by_user.get(uid, {}), window, gran) for uid in user_ids}


def _completion_series_batch(
    db: Session,
    org_id: UUID,
    user_ids: list[UUID],
    window: DateRange,
    gran: str,
) -> dict[UUID, list[dict[str, Any]]]:
    """Cumulative module completion % within the window (0–100), batched."""
    out: dict[UUID, list[dict[str, Any]]] = {uid: _empty_points(window, gran) for uid in user_ids}
    if not user_ids:
        return out

    enrollments = (
        db.query(HatchEnrollment)
        .filter(
            HatchEnrollment.organization_id == org_id,
            HatchEnrollment.user_id.in_(user_ids),
        )
        .order_by(HatchEnrollment.enrolled_at.desc())
        .all()
    )
    # Latest enrollment per user
    enrollment_by_user: dict[UUID, HatchEnrollment] = {}
    for enrollment in enrollments:
        if enrollment.user_id not in enrollment_by_user:
            enrollment_by_user[enrollment.user_id] = enrollment

    if not enrollment_by_user:
        return out

    enrollment_ids = [e.id for e in enrollment_by_user.values()]
    progress_rows = (
        db.query(HatchModuleProgress)
        .filter(HatchModuleProgress.enrollment_id.in_(enrollment_ids))
        .all()
    )
    progress_by_enrollment: dict[Any, list[HatchModuleProgress]] = defaultdict(list)
    for row in progress_rows:
        progress_by_enrollment[row.enrollment_id].append(row)

    for uid, enrollment in enrollment_by_user.items():
        rows = progress_by_enrollment.get(enrollment.id, [])
        total_modules = max(1, len(rows)) if rows else 1
        cumulative = 0.0
        by_day: dict[date, int] = defaultdict(int)
        for p in rows:
            if p.completed_at is None:
                continue
            d = p.completed_at.date()
            if d < window.start:
                cumulative += 1.0
            elif d <= window.end:
                by_day[d] += 1

        points: list[dict[str, Any]] = []
        running = cumulative
        for start in iter_bucket_starts(window, by=gran):
            if gran == "day":
                sample = by_day.get(start, 0)
                running += sample
            else:
                sample = 0
                cursor = start
                while cursor < start + timedelta(days=7) and cursor <= window.end:
                    n = by_day.get(cursor, 0)
                    running += n
                    sample += n
                    cursor += timedelta(days=1)
            pct = min(100.0, round((running / total_modules) * 100.0, 1))
            points.append(
                {
                    "date": start.isoformat(),
                    "raw_value": pct if sample > 0 or running > 0 else None,
                    "sample_size": sample if sample else (1 if running > 0 else 0),
                }
            )
        last: Optional[float] = None
        for p in points:
            if p["raw_value"] is not None:
                last = p["raw_value"]
            elif last is not None:
                p["raw_value"] = last
                p["sample_size"] = max(1, int(p["sample_size"] or 0))
        out[uid] = points

    return out


def _series_batch(
    db: Session,
    org_id: UUID,
    user_ids: list[UUID],
    metric: str,
    window: DateRange,
) -> dict[UUID, list[dict[str, Any]]]:
    gran = choose_bucket_granularity(window)
    if metric == "practice":
        return _practice_series_batch(db, user_ids, window, gran)
    if metric == "completion":
        return _completion_series_batch(db, org_id, user_ids, window, gran)
    return _readiness_series_batch(db, user_ids, window, gran)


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

    # Default: most active reps (up to 4) by recent session count
    if not selected_ids:
        selected_ids = _default_rep_ids(db, org_id, all_reps, window, limit=4)

    rep_meta = {UUID(r["user_id"]): r for r in all_reps}
    series_by_user = _series_batch(db, org_id, selected_ids, metric, window)

    series_out: list[dict[str, Any]] = []
    any_data = False
    for uid in selected_ids:
        meta = rep_meta.get(uid)
        if not meta:
            continue
        points = series_by_user.get(uid) or _empty_points(window, choose_bucket_granularity(window))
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
    del org_id  # selection is org-scoped via all_reps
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

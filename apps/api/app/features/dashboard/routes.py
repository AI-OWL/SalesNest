"""Dashboard hero-chart HTTP API.

All handlers are plain ``def`` so FastAPI runs sync SQLAlchemy work in a
threadpool and never blocks the uvicorn event loop (/health stays responsive).
"""

from __future__ import annotations

from datetime import date
from typing import Optional
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.features.auth import AuthContext, require_admin, require_org

from .defaults import get_default_metrics_for_admin
from .preferences import get_saved_chart_preference, upsert_chart_preference
from .rep_improvement import build_rep_improvement
from .schemas import (
    ChartAnnotationOut,
    ChartPointOut,
    ChartPreferenceBody,
    ChartPreferenceResponse,
    ChartSeriesOut,
    HeroChartResponse,
    HeroChartWindowOut,
    MetricOptionOut,
    RepImprovementResponse,
)
from .service import build_hero_chart, list_available_metrics
from .types import HeroChartResult

router = APIRouter()


def _serialize(
    result: HeroChartResult, *, selected: list[str], time_window: str
) -> HeroChartResponse:
    series_out: list[ChartSeriesOut] = []
    for s in result.series:
        points = [
            ChartPointOut(
                date=p.date.isoformat(),
                raw_value=p.value if p.sample_size > 0 else None,
                indexed_value=p.indexed_value,
                sample_size=p.sample_size,
            )
            for p in s.points
        ]
        annotations = [
            ChartAnnotationOut(
                date=a["date"],
                label=a["label"],
                source=a.get("source"),
            )
            for a in s.annotations
        ]
        series_out.append(
            ChartSeriesOut(
                metric_key=s.metric_key,
                label=s.label,
                unit=s.unit,
                current_value=s.current_value,
                delta_vs_previous_period=s.delta_vs_previous_period,
                points=points,
                annotations=annotations,
                cohort_id=s.cohort_id,
                cohort_label=s.cohort_label,
            )
        )
    return HeroChartResponse(
        mode=result.mode,
        window=HeroChartWindowOut(
            start=result.window.start.isoformat(),
            end=result.window.end.isoformat(),
        ),
        aggregation=result.aggregation,
        series=series_out,
        dollar_impact_note=result.dollar_impact_note,
        insufficient_data=result.insufficient_data,
        insufficient_data_message=result.insufficient_data_message,
        selected_metrics=selected,
        time_window=time_window,
    )


@router.get("/metrics", response_model=list[MetricOptionOut])
def list_metrics(auth: AuthContext = Depends(require_admin())):
    del auth
    return [MetricOptionOut(**m) for m in list_available_metrics()]


@router.get("/rep-improvement", response_model=RepImprovementResponse)
def get_rep_improvement(
    user_ids: Optional[str] = Query(
        None,
        description="Comma-separated profile UUIDs (max 8). Empty = auto-pick active reps.",
    ),
    metric: str = Query(
        "readiness",
        description="readiness | practice | completion",
    ),
    window: Optional[str] = Query(
        "90d",
        description="Time window: 30d | 90d | ytd | custom",
    ),
    custom_start: Optional[date] = Query(None),
    custom_end: Optional[date] = Query(None),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    time_window = window or "90d"
    if time_window not in {"30d", "90d", "ytd", "custom"}:
        raise HTTPException(status_code=400, detail="Invalid window")

    parsed_ids: list[UUID] = []
    if user_ids:
        for part in user_ids.split(","):
            part = part.strip()
            if not part:
                continue
            try:
                parsed_ids.append(UUID(part))
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Invalid user_id: {part}") from exc

    data = build_rep_improvement(
        db,
        auth.org_id,
        user_ids=parsed_ids or None,
        time_window=time_window,
        metric=metric,
        custom_start=custom_start,
        custom_end=custom_end,
    )
    return RepImprovementResponse(**data)


@router.get("/rep-improvement/me", response_model=RepImprovementResponse)
def get_my_rep_improvement(
    metric: str = Query("readiness", description="readiness | practice | completion"),
    window: Optional[str] = Query("90d", description="Time window: 30d | 90d | ytd"),
    auth: AuthContext = Depends(require_org()),
    db: Session = Depends(get_db),
):
    """Signed-in rep's own improvement series. Never exposes teammates."""
    time_window = window or "90d"
    if time_window not in {"30d", "90d", "ytd"}:
        raise HTTPException(status_code=400, detail="Invalid window")

    me = str(auth.user_id)
    data = build_rep_improvement(
        db,
        auth.org_id,
        user_ids=[auth.user_id],
        time_window=time_window,
        metric=metric,
    )
    # The builder auto-picks other reps when the requested id is not on the roster.
    data["series"] = [s for s in data["series"] if s["user_id"] == me]
    data["selected_user_ids"] = [me] if data["series"] else []
    data["reps"] = [r for r in data["reps"] if r["user_id"] == me]
    if not data["series"]:
        data["insufficient_data"] = True
    data["insufficient_data_message"] = (
        "Not enough practice yet. Finish a few scored roleplays and your trend shows up here."
        if data["insufficient_data"]
        else None
    )
    return RepImprovementResponse(**data)


@router.get("/hero-chart", response_model=HeroChartResponse)
def get_hero_chart(
    metrics: Optional[str] = Query(
        None,
        description="Comma-separated metric registry keys (max 4)",
    ),
    window: Optional[str] = Query(
        None,
        description="Time window: 30d | 90d | ytd | custom",
    ),
    custom_start: Optional[date] = Query(None),
    custom_end: Optional[date] = Query(None),
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    requested = [m.strip() for m in metrics.split(",") if m.strip()] if metrics else None
    time_window = window or "90d"
    if time_window not in {"30d", "90d", "ytd", "custom"}:
        raise HTTPException(status_code=400, detail="Invalid window")

    org_id = auth.org_id
    user_id = auth.user_id

    result = build_hero_chart(
        db,
        org_id=org_id,
        dealership_id=org_id,
        user_id=user_id,
        metrics=requested,
        time_window=time_window,
        custom_start=custom_start,
        custom_end=custom_end,
    )
    selected = [s.metric_key for s in result.series]
    # Deduplicate while preserving order (cohorts share metric_key)
    seen: list[str] = []
    for key in selected:
        if key not in seen:
            seen.append(key)
    if not seen:
        seen = get_default_metrics_for_admin(db, org_id, org_id, user_id)
    return _serialize(result, selected=seen, time_window=time_window)


@router.get("/chart-preference", response_model=ChartPreferenceResponse)
def get_chart_preference(
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    saved = get_saved_chart_preference(db, auth.user_id, auth.org_id)
    if saved:
        return ChartPreferenceResponse(**saved)
    defaults = get_default_metrics_for_admin(db, auth.org_id, auth.org_id, auth.user_id)
    return ChartPreferenceResponse(
        selected_metrics=defaults,
        time_window="90d",
        custom_window_start=None,
        custom_window_end=None,
        updated_at=None,
    )


@router.put("/chart-preference", response_model=ChartPreferenceResponse)
def put_chart_preference(
    body: ChartPreferenceBody,
    auth: AuthContext = Depends(require_admin()),
    db: Session = Depends(get_db),
):
    if not auth.org_id:
        raise HTTPException(status_code=400, detail="User has no organization")

    try:
        data = upsert_chart_preference(
            db,
            auth.user_id,
            auth.org_id,
            selected_metrics=body.selected_metrics,
            time_window=body.time_window,
            custom_window_start=body.custom_window_start,
            custom_window_end=body.custom_window_end,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    return ChartPreferenceResponse(**data)

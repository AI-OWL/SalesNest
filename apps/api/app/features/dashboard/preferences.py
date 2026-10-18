"""Persist and load per-user hero-chart preferences."""

from __future__ import annotations

from datetime import date, datetime, timezone
from typing import Any, Optional
from uuid import UUID

from sqlalchemy.orm import Session

from app.models.dashboard_chart_preferences import DashboardChartPreference

from . import constants
from .metric_registry import METRIC_REGISTRY, filter_valid_metric_keys, is_registered_metric

ALLOWED_WINDOWS = {"30d", "90d", "ytd", "custom"}


def get_saved_chart_preference(
    db: Session,
    user_id: UUID,
    dealership_id: UUID,
) -> Optional[dict[str, Any]]:
    row = (
        db.query(DashboardChartPreference)
        .filter(
            DashboardChartPreference.user_id == user_id,
            DashboardChartPreference.dealership_id == dealership_id,
        )
        .first()
    )
    if not row:
        return None
    return {
        "selected_metrics": list(row.selected_metrics or []),
        "time_window": row.time_window,
        "custom_window_start": row.custom_window_start,
        "custom_window_end": row.custom_window_end,
        "updated_at": row.updated_at,
    }


def upsert_chart_preference(
    db: Session,
    user_id: UUID,
    dealership_id: UUID,
    *,
    selected_metrics: list[str],
    time_window: str,
    custom_window_start: Optional[date] = None,
    custom_window_end: Optional[date] = None,
) -> dict[str, Any]:
    if time_window not in ALLOWED_WINDOWS:
        raise ValueError(f"Invalid time_window: {time_window}")

    valid, deprecated = filter_valid_metric_keys(selected_metrics)
    if deprecated:
        allowed = ", ".join(sorted(METRIC_REGISTRY.keys()))
        raise ValueError(f"Unknown metrics: {', '.join(deprecated)}. Allowed: {allowed}")
    if len(valid) > constants.MAX_SELECTED_METRICS:
        raise ValueError(f"At most {constants.MAX_SELECTED_METRICS} metrics allowed")
    if not valid:
        raise ValueError("selected_metrics must contain at least one registry key")
    for key in valid:
        if not is_registered_metric(key):
            raise ValueError(f"Unknown metric: {key}")

    if time_window == "custom":
        if not custom_window_start or not custom_window_end:
            raise ValueError("custom_window_start and custom_window_end required for custom window")

    row = (
        db.query(DashboardChartPreference)
        .filter(
            DashboardChartPreference.user_id == user_id,
            DashboardChartPreference.dealership_id == dealership_id,
        )
        .first()
    )
    now = datetime.now(timezone.utc)
    if row is None:
        row = DashboardChartPreference(
            user_id=user_id,
            dealership_id=dealership_id,
            selected_metrics=valid,
            time_window=time_window,
            custom_window_start=custom_window_start,
            custom_window_end=custom_window_end,
            updated_at=now,
        )
        db.add(row)
    else:
        row.selected_metrics = valid
        row.time_window = time_window
        row.custom_window_start = custom_window_start
        row.custom_window_end = custom_window_end
        row.updated_at = now
    db.commit()
    db.refresh(row)
    return {
        "selected_metrics": list(row.selected_metrics or []),
        "time_window": row.time_window,
        "custom_window_start": row.custom_window_start,
        "custom_window_end": row.custom_window_end,
        "updated_at": row.updated_at,
    }

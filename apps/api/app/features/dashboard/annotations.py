"""Deterministic chart annotations and dollar-impact notes (no LLM)."""

from __future__ import annotations

from datetime import date
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from . import constants
from .compute import compute_metric
from .data_access import get_deal_size_avg, get_dealership_events
from .types import DateRange, TimeSeries


def detect_significant_slope_changes(series: TimeSeries) -> list[date]:
    """Relative first-difference threshold on points with sample_size > 0."""
    pts = [p for p in series.points if p.sample_size > 0]
    if len(pts) < 2:
        return []
    out: list[date] = []
    for i in range(1, len(pts)):
        prev, cur = pts[i - 1], pts[i]
        base = abs(prev.value) if abs(prev.value) > 1e-9 else 1.0
        rel = abs(cur.value - prev.value) / base
        if rel >= constants.SLOPE_CHANGE_THRESHOLD:
            out.append(cur.date)
    return out


def match_events_to_inflections(
    events,
    inflection_dates: list[date],
    *,
    tolerance_days: int = 3,
) -> list[dict]:
    """Attach a real event only when it falls near an inflection; never fabricate."""
    if not events or not inflection_dates:
        return []
    used_event_idx: set[int] = set()
    annotations: list[dict] = []
    for inf in inflection_dates:
        best_i: Optional[int] = None
        best_dist = tolerance_days + 1
        for i, ev in enumerate(events):
            if i in used_event_idx:
                continue
            dist = abs((ev.event_date - inf).days)
            if dist <= tolerance_days and dist < best_dist:
                best_dist = dist
                best_i = i
        if best_i is None:
            continue
        used_event_idx.add(best_i)
        ev = events[best_i]
        annotations.append(
            {
                "date": ev.event_date.isoformat(),
                "label": ev.label,
                "source": ev.source,
            }
        )
    return annotations


def get_chart_annotations(
    db: Session,
    dealership_id: UUID,
    metric_key: str,
    window: DateRange,
    series: TimeSeries,
) -> list[dict]:
    events = get_dealership_events(db, dealership_id, window)
    inflections = detect_significant_slope_changes(series)
    return match_events_to_inflections(events, inflections)


def _format_dollar_note(delta: float) -> str:
    sign = "additional" if delta >= 0 else "less"
    abs_delta = abs(delta)
    if abs_delta >= 1_000_000:
        pretty = f"${abs_delta / 1_000_000:.1f}M"
    elif abs_delta >= 1_000:
        pretty = f"${abs_delta / 1_000:.0f}K"
    else:
        pretty = f"${abs_delta:,.0f}"
    return f"This is worth ~{pretty} in {sign} pipeline this period"


def compute_metric_delta_in_dollars(
    db: Session,
    dealership_id: UUID,
    primary_metric: str,
    window: DateRange,
) -> Optional[float]:
    if primary_metric not in {"close_rate", "revenue_per_rep"}:
        return None

    series = compute_metric(db, primary_metric, dealership_id, dealership_id, window)
    vals = series.values
    if len(vals) < 2:
        return None

    mid = len(vals) // 2
    first_avg = sum(vals[:mid]) / mid if mid else vals[0]
    second_avg = sum(vals[mid:]) / max(1, len(vals) - mid)
    delta = second_avg - first_avg

    if primary_metric == "revenue_per_rep":
        return delta

    # close_rate: translate rate delta × avg deal size × rough deal volume proxy
    deal_size = get_deal_size_avg(db, dealership_id) or 25_000.0
    sample = sum(p.sample_size for p in series.points if p.sample_size > 0)
    volume_proxy = max(sample, 10)
    return delta * deal_size * volume_proxy


def get_dollar_impact_note(
    db: Session,
    dealership_id: UUID,
    primary_metric: str,
    window: DateRange,
) -> Optional[str]:
    if primary_metric not in {"close_rate", "revenue_per_rep"}:
        return None
    delta = compute_metric_delta_in_dollars(db, dealership_id, primary_metric, window)
    if delta is None or abs(delta) < constants.MIN_DOLLAR_NOTE_THRESHOLD:
        return None
    return _format_dollar_note(delta)

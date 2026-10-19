"""Hero-chart orchestration: metrics → normalize → annotations → response."""

from __future__ import annotations

from datetime import date, timedelta
from typing import Optional
from uuid import UUID

from sqlalchemy.orm import Session

from .annotations import get_chart_annotations, get_dollar_impact_note
from .cohorts import get_hero_chart_cohorts, resolve_aggregation_mode
from .compute import compute_metric, resolve_benchmark
from .defaults import resolve_metrics_selection
from .metric_registry import METRIC_REGISTRY, get_metric_config
from .normalization import normalize_series
from .preferences import get_saved_chart_preference
from .types import DateRange, HeroChartResult, MetricSeriesResult, TimeSeries


def resolve_window(
    time_window: str,
    *,
    custom_start: Optional[date] = None,
    custom_end: Optional[date] = None,
) -> DateRange:
    today = date.today()
    if time_window == "custom" and custom_start and custom_end:
        start, end = custom_start, custom_end
        if start > end:
            start, end = end, start
        return DateRange(start=start, end=end)
    if time_window == "30d":
        return DateRange(start=today - timedelta(days=29), end=today)
    if time_window == "ytd":
        return DateRange(start=date(today.year, 1, 1), end=today)
    # default 90d
    return DateRange(start=today - timedelta(days=89), end=today)


def _prior_window(window: DateRange) -> DateRange:
    span = window.days
    return DateRange(
        start=window.start - timedelta(days=span),
        end=window.start - timedelta(days=1),
    )


def _current_and_delta(
    series: TimeSeries, prior: TimeSeries
) -> tuple[Optional[float], Optional[float]]:
    cur_vals = series.values
    if not cur_vals:
        return None, None
    current = cur_vals[-1]
    prior_vals = prior.values
    if not prior_vals:
        return current, None
    prior_avg = sum(prior_vals) / len(prior_vals)
    if abs(prior_avg) < 1e-9:
        return current, None
    # Percent change vs prior-period average
    delta_pct = ((current - prior_avg) / abs(prior_avg)) * 100.0
    return current, round(delta_pct, 1)


def _series_has_real_data(series_list: list[TimeSeries]) -> bool:
    return any(s.has_data for s in series_list)


def build_hero_chart(
    db: Session,
    *,
    org_id: UUID,
    dealership_id: UUID,
    user_id: UUID,
    metrics: Optional[list[str]] = None,
    time_window: Optional[str] = None,
    custom_start: Optional[date] = None,
    custom_end: Optional[date] = None,
) -> HeroChartResult:
    saved = get_saved_chart_preference(db, user_id, dealership_id)

    selected = resolve_metrics_selection(db, org_id, dealership_id, user_id, metrics)

    window_key = time_window
    if not window_key and saved:
        window_key = saved.get("time_window") or "90d"
        if window_key == "custom":
            custom_start = custom_start or saved.get("custom_window_start")
            custom_end = custom_end or saved.get("custom_window_end")
    window_key = window_key or "90d"
    window = resolve_window(window_key, custom_start=custom_start, custom_end=custom_end)
    prior = _prior_window(window)

    mode = "raw" if len(selected) == 1 else "indexed"
    aggregation = resolve_aggregation_mode(db, dealership_id)

    result_series: list[MetricSeriesResult] = []
    all_raw: list[TimeSeries] = []

    for metric_key in selected:
        cfg = get_metric_config(metric_key)
        if not cfg:
            continue
        benchmark = resolve_benchmark(db, metric_key, org_id, dealership_id)
        metric_cfg = {**cfg, "benchmark_value": benchmark}

        if aggregation == "cohort" and len(selected) >= 1:
            cohort_series = get_hero_chart_cohorts(db, org_id, dealership_id, metric_key, window)
        else:
            cohort_series = [compute_metric(db, metric_key, org_id, dealership_id, window)]

        prior_series = compute_metric(db, metric_key, org_id, dealership_id, prior)

        for series in cohort_series:
            all_raw.append(series)
            normalized = normalize_series(
                series,
                metric_cfg,
                mode,
                benchmark_value=benchmark,
            )
            current, delta = _current_and_delta(normalized, prior_series)
            # Display convenience: percent metrics as 0–100 for raw mode
            display_current = current
            if (
                mode == "raw"
                and cfg.get("unit") == "percent"
                and display_current is not None
                and display_current <= 1.0
            ):
                display_current = round(display_current * 100.0, 1)
                for p in normalized.points:
                    if p.sample_size > 0 and p.value <= 1.0:
                        p.value = p.value * 100.0

            annotations = get_chart_annotations(db, dealership_id, metric_key, window, normalized)
            label = cfg["label"]
            if series.cohort_label and aggregation == "cohort" and len(cohort_series) > 1:
                label = f"{cfg['label']} · {series.cohort_label}"

            result_series.append(
                MetricSeriesResult(
                    metric_key=metric_key,
                    label=label,
                    unit=cfg["unit"],
                    current_value=display_current,
                    delta_vs_previous_period=delta,
                    points=normalized.points,
                    annotations=annotations,
                    cohort_id=series.cohort_id,
                    cohort_label=series.cohort_label,
                )
            )

    insufficient = not _series_has_real_data(all_raw)
    primary = selected[0] if selected else "close_rate"
    dollar_note = None
    if not insufficient:
        dollar_note = get_dollar_impact_note(db, dealership_id, primary, window)

    return HeroChartResult(
        mode=mode,  # type: ignore[arg-type]
        window=window,
        aggregation=aggregation,  # type: ignore[arg-type]
        series=result_series,
        dollar_impact_note=dollar_note,
        insufficient_data=insufficient,
        insufficient_data_message=(
            "Not enough data yet — check back after your first week of activity"
            if insufficient
            else None
        ),
        org_id=org_id,
    )


def list_available_metrics() -> list[dict]:
    return [
        {
            "key": key,
            "label": cfg["label"],
            "unit": cfg["unit"],
            "higher_is_better": cfg["higher_is_better"],
            "has_benchmark": cfg.get("benchmark_fn") is not None,
        }
        for key, cfg in METRIC_REGISTRY.items()
    ]

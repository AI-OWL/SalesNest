"""Shared types for hero-chart metric computation."""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID


@dataclass(frozen=True)
class DateRange:
    start: date
    end: date

    @property
    def start_dt(self) -> datetime:
        from datetime import time, timezone

        return datetime.combine(self.start, time.min, tzinfo=timezone.utc)

    @property
    def end_dt(self) -> datetime:
        from datetime import time, timezone

        return datetime.combine(self.end, time.max.replace(microsecond=0), tzinfo=timezone.utc)

    @property
    def days(self) -> int:
        return max(1, (self.end - self.start).days + 1)


@dataclass
class TimeSeriesPoint:
    date: date
    value: float
    sample_size: int
    indexed_value: Optional[float] = None


@dataclass
class TimeSeries:
    points: list[TimeSeriesPoint] = field(default_factory=list)
    cohort_id: Optional[str] = None
    cohort_label: Optional[str] = None

    @property
    def has_data(self) -> bool:
        return any(p.sample_size > 0 for p in self.points)

    @property
    def values(self) -> list[float]:
        return [p.value for p in self.points if p.sample_size > 0]


MetricUnit = Literal["percent", "weeks", "index", "currency"]
NormMode = Literal["raw", "indexed"]
AggregationMode = Literal["org_level", "cohort"]
TimeWindowKey = Literal["30d", "90d", "ytd", "custom"]


@dataclass
class MetricSeriesResult:
    metric_key: str
    label: str
    unit: MetricUnit
    current_value: Optional[float]
    delta_vs_previous_period: Optional[float]
    points: list[TimeSeriesPoint]
    annotations: list[dict]
    cohort_id: Optional[str] = None
    cohort_label: Optional[str] = None


@dataclass
class HeroChartResult:
    mode: NormMode
    window: DateRange
    aggregation: AggregationMode
    series: list[MetricSeriesResult]
    dollar_impact_note: Optional[str]
    insufficient_data: bool = False
    insufficient_data_message: Optional[str] = None
    org_id: Optional[UUID] = None

"""Pydantic schemas for dashboard hero-chart API."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator


class ChartPointOut(BaseModel):
    date: str
    raw_value: Optional[float] = None
    indexed_value: Optional[float] = None
    sample_size: int = 0


class ChartAnnotationOut(BaseModel):
    date: str
    label: str
    source: Optional[str] = None


class ChartSeriesOut(BaseModel):
    metric_key: str
    label: str
    unit: str
    current_value: Optional[float] = None
    delta_vs_previous_period: Optional[float] = None
    points: list[ChartPointOut] = Field(default_factory=list)
    annotations: list[ChartAnnotationOut] = Field(default_factory=list)
    cohort_id: Optional[str] = None
    cohort_label: Optional[str] = None


class HeroChartWindowOut(BaseModel):
    start: str
    end: str


class HeroChartResponse(BaseModel):
    mode: Literal["raw", "indexed"]
    window: HeroChartWindowOut
    aggregation: Literal["org_level", "cohort"]
    series: list[ChartSeriesOut]
    dollar_impact_note: Optional[str] = None
    insufficient_data: bool = False
    insufficient_data_message: Optional[str] = None
    selected_metrics: list[str] = Field(default_factory=list)
    time_window: str = "90d"


class ChartPreferenceBody(BaseModel):
    selected_metrics: list[str] = Field(..., min_length=1, max_length=4)
    time_window: Literal["30d", "90d", "ytd", "custom"] = "90d"
    custom_window_start: Optional[date] = None
    custom_window_end: Optional[date] = None

    @field_validator("selected_metrics")
    @classmethod
    def _dedupe(cls, v: list[str]) -> list[str]:
        seen: list[str] = []
        for key in v:
            if key not in seen:
                seen.append(key)
        return seen


class ChartPreferenceResponse(BaseModel):
    selected_metrics: list[str]
    time_window: str
    custom_window_start: Optional[date] = None
    custom_window_end: Optional[date] = None
    updated_at: Optional[datetime] = None


class MetricOptionOut(BaseModel):
    key: str
    label: str
    unit: str
    higher_is_better: bool
    has_benchmark: bool


class RepOptionOut(BaseModel):
    user_id: str
    full_name: str
    email: Optional[str] = None
    progress_percent: Optional[float] = None
    initials: str
    status: Optional[str] = None


class RepImprovementPointOut(BaseModel):
    date: str
    raw_value: Optional[float] = None
    sample_size: int = 0


class RepImprovementSeriesOut(BaseModel):
    user_id: str
    label: str
    initials: str
    email: Optional[str] = None
    current_value: Optional[float] = None
    delta_vs_start: Optional[float] = None
    points: list[RepImprovementPointOut] = Field(default_factory=list)


class ImprovementMetricOptionOut(BaseModel):
    key: str
    label: str
    unit: str
    description: str


class RepImprovementResponse(BaseModel):
    metric: str
    metric_label: str
    unit: str
    window: HeroChartWindowOut
    time_window: str
    selected_user_ids: list[str] = Field(default_factory=list)
    series: list[RepImprovementSeriesOut] = Field(default_factory=list)
    reps: list[RepOptionOut] = Field(default_factory=list)
    insufficient_data: bool = False
    insufficient_data_message: Optional[str] = None
    available_metrics: list[ImprovementMetricOptionOut] = Field(default_factory=list)

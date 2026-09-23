"""Command Center API contracts — one payload for the unified C-level dashboard."""

from __future__ import annotations

from datetime import datetime
from typing import Dict, List, Literal, Optional

from pydantic import BaseModel, Field

TrendDirection = Literal["up", "down", "flat", "unknown"]
SystemStatus = Literal["healthy", "degraded", "down"]
DataStatus = Literal["live", "partial", "unavailable"]
AlertSeverity = Literal["p0", "p1", "warn", "info"]
RoleTag = Literal["all", "founder", "ceo", "cto", "cmo"]
DateRangeKey = Literal["today", "7d", "30d", "qtd", "ytd"]


class SparkPoint(BaseModel):
    label: str
    value: float = 0


class KpiCardOut(BaseModel):
    key: str
    label: str
    value: str
    numeric_value: float = 0
    trend_pct: Optional[float] = None
    trend_direction: TrendDirection = "unknown"
    insight_text: str
    sparkline: List[SparkPoint] = Field(default_factory=list)
    alert: bool = False
    href: str = "/ops/overview"
    role_tags: List[RoleTag] = Field(default_factory=lambda: ["all"])


class NamedPoint(BaseModel):
    label: str
    values: Dict[str, float] = Field(default_factory=dict)


class SlicePoint(BaseModel):
    name: str
    value: float = 0
    share_pct: float = 0
    tone: Optional[str] = None
    href: Optional[str] = None
    id: Optional[str] = None


class RankedBarPoint(BaseModel):
    id: Optional[str] = None
    name: str
    value: float = 0
    tone: str = "info"
    href: Optional[str] = None
    subtitle: Optional[str] = None


class ScatterPoint(BaseModel):
    id: Optional[str] = None
    name: str
    x: float = 0
    y: float = 0
    tone: str = "info"
    href: Optional[str] = None


class FunnelStage(BaseModel):
    stage: str
    count: int = 0


class GaugeOut(BaseModel):
    key: str
    label: str
    value: float = 0
    unit: str = "%"
    threshold: Optional[float] = None
    status: Literal["ok", "warn", "crit", "unavailable"] = "unavailable"
    insight_text: str = ""


class HeatCell(BaseModel):
    row: str
    col: str
    value: float = 0


class IncidentBlock(BaseModel):
    id: str
    severity: str
    service: str
    title: str
    opened_at: datetime
    resolved_at: Optional[datetime] = None
    href: str = "/ops/reliability"


class AlertOut(BaseModel):
    id: str
    severity: AlertSeverity
    module: str
    message: str
    created_at: datetime
    href: Optional[str] = None
    resolved: bool = False
    role_tags: List[RoleTag] = Field(default_factory=lambda: ["all"])


class ChartBlock(BaseModel):
    insight_text: str
    href: str
    data_status: DataStatus = "live"
    last_updated_at: Optional[datetime] = None


class ComboSeriesOut(ChartBlock):
    points: List[NamedPoint] = Field(default_factory=list)
    bar_keys: List[str] = Field(default_factory=list)
    line_keys: List[str] = Field(default_factory=list)


class StackedSeriesOut(ChartBlock):
    points: List[NamedPoint] = Field(default_factory=list)
    keys: List[str] = Field(default_factory=list)


class DonutOut(ChartBlock):
    slices: List[SlicePoint] = Field(default_factory=list)


class FunnelOut(ChartBlock):
    stages: List[FunnelStage] = Field(default_factory=list)


class RankedBarsOut(ChartBlock):
    bars: List[RankedBarPoint] = Field(default_factory=list)


class ScatterOut(ChartBlock):
    points: List[ScatterPoint] = Field(default_factory=list)
    x_label: str = "Revenue"
    y_label: str = "Cost % of revenue"


class GroupedBarsOut(ChartBlock):
    points: List[NamedPoint] = Field(default_factory=list)
    keys: List[str] = Field(default_factory=list)


class GaugesOut(ChartBlock):
    items: List[GaugeOut] = Field(default_factory=list)


class HeatmapOut(ChartBlock):
    rows: List[str] = Field(default_factory=list)
    cols: List[str] = Field(default_factory=list)
    cells: List[HeatCell] = Field(default_factory=list)


class TimelineOut(ChartBlock):
    items: List[IncidentBlock] = Field(default_factory=list)
    window_days: int = 14


class CommandCenterOverviewOut(BaseModel):
    range: DateRangeKey = "30d"
    generated_at: datetime
    last_updated_at: datetime
    system_status: SystemStatus = "healthy"
    status_message: str
    open_p0_p1: int = 0
    kpis: List[KpiCardOut] = Field(default_factory=list)
    revenue_vs_margin: ComboSeriesOut
    opex_stack: StackedSeriesOut
    revenue_concentration: DonutOut
    client_funnel: FunnelOut
    top_clients: RankedBarsOut
    profitability_map: ScatterOut
    llm_by_provider: StackedSeriesOut
    llm_by_model: GroupedBarsOut
    llm_latency: GaugesOut
    llm_errors: HeatmapOut
    uptime: StackedSeriesOut
    cloud_spend: StackedSeriesOut
    live_gauges: GaugesOut
    incident_timeline: TimelineOut
    headcount: StackedSeriesOut
    attrition: ComboSeriesOut
    employee_cost: DonutOut
    marketing_funnel: FunnelOut
    cac_by_channel: RankedBarsOut
    ltv_cac: ComboSeriesOut
    alerts: List[AlertOut] = Field(default_factory=list)
    unread_alert_count: int = 0


class CommandCenterStatusOut(BaseModel):
    system_status: SystemStatus
    status_message: str
    open_p0_p1: int = 0
    unread_alert_count: int = 0
    last_updated_at: datetime


class CommandCenterAlertsOut(BaseModel):
    items: List[AlertOut] = Field(default_factory=list)
    unread_count: int = 0
    last_updated_at: datetime


class DetailStatOut(BaseModel):
    label: str
    value: str
    hint: Optional[str] = None


class DetailSeriesPointOut(BaseModel):
    label: str
    value: float = 0


class DetailRowOut(BaseModel):
    label: str
    value: str
    share_pct: Optional[float] = None
    tone: Optional[str] = None
    href: Optional[str] = None


class CommandCenterDetailOut(BaseModel):
    key: str
    title: str
    subtitle: str
    primary_value: str
    numeric_value: float = 0
    trend_pct: Optional[float] = None
    trend_direction: TrendDirection = "unknown"
    why: str
    stats: List[DetailStatOut] = Field(default_factory=list)
    series: List[DetailSeriesPointOut] = Field(default_factory=list)
    rows: List[DetailRowOut] = Field(default_factory=list)
    forecast_label: Optional[str] = None
    forecast_value: Optional[str] = None
    forecast_hint: Optional[str] = None
    llm_insight: Optional[str] = None
    used_llm: bool = False
    source_href: str = "/ops/overview"
    data_status: DataStatus = "live"
    last_updated_at: datetime
    range: DateRangeKey = "30d"


class DashboardLayoutOut(BaseModel):
    widget_order: List[str] = Field(default_factory=list)
    density: Literal["comfortable", "compact"] = "comfortable"
    role_view: RoleTag = "all"
    source: Literal["default", "user"] = "default"

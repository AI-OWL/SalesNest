"""Infra + SaaS cost schemas for platform ops."""

from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

InfraSourceStatus = Literal["live", "estimated", "unavailable"]
InfraKpiKey = Literal[
    "total_mtd",
    "aws",
    "llm_api",
    "supabase",
    "projected_eom",
]


class CostSeriesPoint(BaseModel):
    date: str
    amount_usd: float
    label: Optional[str] = None


class CostLineItem(BaseModel):
    id: str
    category: str
    service: str
    amount_usd: float
    share_pct: float = 0
    source: InfraSourceStatus = "estimated"
    hint: Optional[str] = None


class InfraKpiOut(BaseModel):
    key: InfraKpiKey
    label: str
    value: str
    hint: str
    amount_usd: float
    trend_direction: Literal["up", "down", "flat"] = "flat"
    trend_pct: Optional[float] = None
    alert: bool = False
    source: InfraSourceStatus = "estimated"


class InfraCostOverviewOut(BaseModel):
    kpis: List[InfraKpiOut]
    daily_total: List[CostSeriesPoint] = Field(default_factory=list)
    by_category: List[CostLineItem] = Field(default_factory=list)
    aws_status: InfraSourceStatus
    supabase_status: InfraSourceStatus
    llm_status: InfraSourceStatus
    forecast_narrative: str
    assumptions: List[str] = Field(default_factory=list)
    generated_at: datetime


class InfraKpiDetailOut(BaseModel):
    key: InfraKpiKey
    title: str
    subtitle: str
    why: str
    amount_usd: float
    source: InfraSourceStatus
    stats: List[dict] = Field(default_factory=list)
    series: List[CostSeriesPoint] = Field(default_factory=list)
    line_items: List[CostLineItem] = Field(default_factory=list)
    assumptions: List[str] = Field(default_factory=list)
    narrative: Optional[str] = None


class DbKpiOut(BaseModel):
    key: str
    label: str
    value: str
    hint: str
    amount: float = 0


class DbTableStat(BaseModel):
    id: str
    table_name: str
    reads: int
    writes: int
    inserts: int
    updates: int
    deletes: int
    live_rows: int
    size_bytes: int
    size_label: str
    share_pct: float = 0
    est_cost_usd: float = 0


class DbClientHit(BaseModel):
    id: str
    client_ip: str
    db_user: Optional[str] = None
    application_name: Optional[str] = None
    state: Optional[str] = None
    wait_event_type: Optional[str] = None
    query_preview: Optional[str] = None
    hit_count: int = 1
    first_seen: Optional[str] = None
    last_seen: Optional[str] = None
    est_cost_usd: float = 0
    source: Literal["live", "sampled"] = "live"


class DbTelemetryOut(BaseModel):
    status: InfraSourceStatus
    message: str
    database_name: str = ""
    stats_reset_at: Optional[str] = None
    plan_mtd_usd: float = 0
    plan_monthly_usd: float = 0
    cost_per_hit_usd: float = 0
    cost_per_1k_hits_usd: float = 0
    reads_per_sec: float = 0
    writes_per_sec: float = 0
    hits_per_sec: float = 0
    kpis: List[DbKpiOut] = Field(default_factory=list)
    top_tables: List[DbTableStat] = Field(default_factory=list)
    active_clients: List[DbClientHit] = Field(default_factory=list)
    ip_clients: List[DbClientHit] = Field(default_factory=list)
    assumptions: List[str] = Field(default_factory=list)
    generated_at: datetime

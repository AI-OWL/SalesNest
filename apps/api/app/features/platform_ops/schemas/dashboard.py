from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

TrendDirection = Literal["up", "down", "flat", "unknown"]
SystemStatus = Literal["healthy", "degraded", "down"]


class DashboardKpiOut(BaseModel):
    key: str
    label: str
    value: str
    hint: str
    trend_direction: TrendDirection = "unknown"
    trend_pct: Optional[int] = None
    badge: Optional[str] = None
    alert: bool = False


class MonthlyActivityPointOut(BaseModel):
    month: str
    new_clients: int = 0
    training_sessions: int = 0


class WeeklyEngagementPointOut(BaseModel):
    week: str
    active_users: int = 0


class HealthSegmentPointOut(BaseModel):
    segment: str
    label: str
    count: int = 0


class RecentActivityOut(BaseModel):
    id: str
    title: str
    subtitle: str
    occurred_at: datetime
    href: Optional[str] = None
    amount_label: Optional[str] = None


class DashboardOverviewOut(BaseModel):
    kpis: List[DashboardKpiOut]
    monthly_activity: List[MonthlyActivityPointOut] = Field(default_factory=list)
    weekly_engagement: List[WeeklyEngagementPointOut] = Field(default_factory=list)
    health_segments: List[HealthSegmentPointOut] = Field(default_factory=list)
    recent_activity: List[RecentActivityOut] = Field(default_factory=list)
    system_status: SystemStatus = "healthy"
    generated_at: datetime


KpiDetailSeverity = Literal["low", "medium", "high", "urgent"]
KpiDetailCategory = Literal["client", "support", "job", "integration", "usage", "billing"]


class KpiRecommendedActionOut(BaseModel):
    label: str
    description: str


class KpiDetailItemOut(BaseModel):
    id: str
    category: KpiDetailCategory
    title: str
    description: str
    severity: KpiDetailSeverity
    organization_name: Optional[str] = None
    occurred_at: Optional[datetime] = None
    action_label: str
    href: str


class KpiDetailOut(BaseModel):
    key: str
    label: str
    summary: str
    total: int
    recommended_actions: List[KpiRecommendedActionOut] = Field(default_factory=list)
    items: List[KpiDetailItemOut] = Field(default_factory=list)

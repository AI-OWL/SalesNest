from __future__ import annotations

from datetime import datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel

DealStatus = Literal["at_risk", "going_cold", "on_track"]
Tone = Literal["good", "mixed", "poor"]


class CallRowOut(BaseModel):
    session_id: UUID
    client_name: Optional[str] = None
    rep_id: Optional[UUID] = None
    rep_name: str
    source: str
    occurred_at: datetime
    duration_seconds: Optional[int] = None
    score: Optional[int] = None
    delivery: Optional[str] = None
    delivery_score: Optional[int] = None
    objection: Optional[str] = None
    objection_overcome: Optional[bool] = None
    flag_reason: Optional[str] = None
    reviewed: bool = False
    assigned_scenario_id: Optional[UUID] = None


class CallListOut(BaseModel):
    items: list[CallRowOut]
    page: int
    page_size: int
    total: int
    flagged_count: int
    avg_practice: Optional[int] = None
    avg_call: Optional[int] = None


class RubricOut(BaseModel):
    key: str
    label: str
    score: int
    insight: Optional[str] = None


class ExcerptOut(BaseModel):
    speaker: Literal["rep", "customer"]
    text: str
    note: Optional[str] = None
    better: Optional[str] = None


class CallDetailOut(CallRowOut):
    summary: Optional[str] = None
    focus: Optional[str] = None
    rubric: list[RubricOut] = []
    excerpts: list[ExcerptOut] = []
    can_assign: bool = False


class TimelineStepOut(BaseModel):
    label: str
    tone: Tone
    at: Optional[datetime] = None


class QuoteOut(BaseModel):
    text: str
    source: str
    at: datetime
    overcome: Optional[bool] = None


class DealOut(BaseModel):
    id: str
    session_id: UUID
    client_name: str
    topic: Optional[str] = None
    rep_name: str
    status: DealStatus
    last_contact_at: datetime
    call_count: int
    score: Optional[int] = None
    assessment: str
    next_step: Optional[str] = None
    timeline: list[TimelineStepOut] = []
    quotes: list[QuoteOut] = []
    warmup_prompt: str
    can_assign: bool = False
    assigned_scenario_id: Optional[UUID] = None


class DealListOut(BaseModel):
    items: list[DealOut]
    window_days: int


class NavCountsOut(BaseModel):
    flagged_calls: int = 0
    deals_at_risk: int = 0
    overdue_roleplays: int = 0

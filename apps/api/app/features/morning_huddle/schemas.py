from __future__ import annotations

from datetime import datetime, time
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class DrillOut(BaseModel):
    scenario_id: str  # stable template id, e.g. "drill:payment"
    title: str
    duration_minutes: int
    eligible_rep_count: int
    lowest_skill_name: Optional[str] = None
    lowest_skill_score: Optional[int] = None
    already_assigned_today: bool
    assigned_rep_ids: list[UUID] = []
    goal: Optional[str] = None


class AgingUnitOut(BaseModel):
    unit_id: UUID
    label: str
    days_on_lot: int
    spiff_bonus: Optional[float] = None
    walkaround_scenario_id: Optional[UUID] = None
    already_assigned_today: bool
    assigned_rep_ids: list[UUID] = []


class FlaggedCallsOut(BaseModel):
    count: int
    review_url: str


class NextDigestOut(BaseModel):
    enabled: bool
    scheduled_at_iso: Optional[str] = None
    display_label: str
    digest_time: str  # "HH:MM"
    timezone: str


class HuddleActionOut(BaseModel):
    kind: Literal["drill", "unit", "inventory", "calls"]
    drill: Optional[DrillOut] = None
    unit: Optional[AgingUnitOut] = None


class HuddleRepOut(BaseModel):
    user_id: UUID
    name: str


class MorningHuddleOut(BaseModel):
    recommended_drill: DrillOut
    aging_unit_spotlight: Optional[AgingUnitOut] = None
    flagged_calls: FlaggedCallsOut
    next_digest: NextDigestOut
    # One page of the full action list: the three items above first, then more drills and units.
    actions: list[HuddleActionOut]
    page: int
    page_size: int
    total: int
    reps: list[HuddleRepOut] = []


class AssignDrillCreate(BaseModel):
    scenario_id: str = Field(max_length=64)
    rep_ids: Optional[list[UUID]] = Field(default=None, min_length=1, max_length=500)


class SpotlightUnitCreate(BaseModel):
    unit_id: UUID
    rep_ids: Optional[list[UUID]] = Field(default=None, min_length=1, max_length=500)


class AssignmentOut(BaseModel):
    assigned_count: int
    scenario_id: UUID
    message: str


class FlaggedCallOut(BaseModel):
    session_id: UUID
    rep_name: str
    client_name: Optional[str] = None
    reason: str
    overall_score: Optional[int] = None
    occurred_at: datetime
    can_assign: bool


class FlaggedCallListOut(BaseModel):
    items: list[FlaggedCallOut]
    page: int
    page_size: int
    total: int


# Postgres rejects NUL characters in text.
_TEXT = r"^[^\x00]*$"


class InventoryUnitIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    vin: str = Field(min_length=5, max_length=32, pattern=r"^[A-Za-z0-9-]+$")
    year: int = Field(ge=1950, le=2100)
    make: str = Field(min_length=1, max_length=80, pattern=_TEXT)
    model: str = Field(min_length=1, max_length=120, pattern=_TEXT)
    trim: Optional[str] = Field(default=None, max_length=120, pattern=_TEXT)
    days_on_lot: int = Field(ge=0, le=5000)
    spiff_bonus: Optional[float] = Field(default=None, ge=0, le=1_000_000)
    status: Literal["available", "sold", "pending"] = "available"


class InventoryImport(BaseModel):
    units: list[InventoryUnitIn] = Field(min_length=1, max_length=2000)


class InventoryImportOut(BaseModel):
    imported: int


class DigestSettingsUpdate(BaseModel):
    enabled: bool
    digest_time: time

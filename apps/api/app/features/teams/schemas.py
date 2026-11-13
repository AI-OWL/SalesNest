"""Pydantic schemas for Custom Teams."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator

from .constants import DESCRIPTION_MAX, NAME_MAX, NAME_MIN

AssignmentType = Literal["module", "scenario", "course", "custom_task"]
AddedSource = Literal["manual", "filter", "suggestion", "system"]
PickerSort = Literal[
    "name",
    "account_joined_at",
    "hatch_enrolled_at",
    "practice_hours",
    "modules_completed",
    "scenarios_practiced",
    "overall_pct",
]


class RepPickerFilters(BaseModel):
    search: Optional[str] = Field(default=None, max_length=120)
    account_joined_from: Optional[datetime] = None
    account_joined_to: Optional[datetime] = None
    hatch_enrolled_from: Optional[datetime] = None
    hatch_enrolled_to: Optional[datetime] = None
    practice_hours_min: Optional[float] = Field(default=None, ge=0)
    practice_hours_max: Optional[float] = Field(default=None, ge=0)
    modules_completed_min: Optional[int] = Field(default=None, ge=0, le=13)
    modules_completed_max: Optional[int] = Field(default=None, ge=0, le=13)
    scenarios_practiced_min: Optional[int] = Field(default=None, ge=0)
    scenarios_practiced_max: Optional[int] = Field(default=None, ge=0)
    overall_pct_min: Optional[float] = Field(default=None, ge=0, le=100)
    overall_pct_max: Optional[float] = Field(default=None, ge=0, le=100)


class PickerRepRow(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    role: str
    account_joined_at: Optional[datetime] = None
    hatch_enrolled_at: Optional[datetime] = None
    practice_hours: Optional[float] = None
    modules_completed: int = 0
    modules_total: int = 13
    scenarios_practiced: Optional[int] = None
    overall_pct: Optional[float] = None


class PickerRepsResponse(BaseModel):
    items: list[PickerRepRow]
    total: int
    page: int
    page_size: int


class PickerResolveRequest(RepPickerFilters):
    pass


class PickerResolveResponse(BaseModel):
    count: int
    user_ids: list[UUID]
    capped: bool
    cap: int


class AssignmentCreateIn(BaseModel):
    assignment_type: AssignmentType
    ref_id: Optional[UUID] = None
    title: str = Field(min_length=1, max_length=256)
    note: Optional[str] = Field(default=None, max_length=1000)
    due_at: Optional[datetime] = None


class TeamCreateIn(BaseModel):
    name: str = Field(min_length=NAME_MIN, max_length=NAME_MAX)
    description: Optional[str] = Field(default=None, max_length=DESCRIPTION_MAX)
    member_ids: list[UUID] = Field(default_factory=list)
    resolve_filter: Optional[RepPickerFilters] = None
    added_source: AddedSource = "manual"
    filter_snapshot: Optional[dict[str, Any]] = None
    assignments: list[AssignmentCreateIn] = Field(default_factory=list)

    @field_validator("name")
    @classmethod
    def trim_name(cls, v: str) -> str:
        cleaned = (v or "").strip()
        if len(cleaned) < NAME_MIN or len(cleaned) > NAME_MAX:
            raise ValueError(f"Team name must be {NAME_MIN}-{NAME_MAX} characters")
        return cleaned

    @field_validator("description")
    @classmethod
    def trim_description(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class TeamPatchIn(BaseModel):
    name: Optional[str] = Field(default=None, min_length=NAME_MIN, max_length=NAME_MAX)
    description: Optional[str] = Field(default=None, max_length=DESCRIPTION_MAX)
    version: int = Field(ge=1)

    @field_validator("name")
    @classmethod
    def trim_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        cleaned = v.strip()
        if len(cleaned) < NAME_MIN or len(cleaned) > NAME_MAX:
            raise ValueError(f"Team name must be {NAME_MIN}-{NAME_MAX} characters")
        return cleaned


class MembersAddIn(BaseModel):
    user_ids: list[UUID] = Field(default_factory=list)
    resolve_filter: Optional[RepPickerFilters] = None
    added_source: AddedSource = "manual"


class AssignmentPatchIn(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=256)
    note: Optional[str] = Field(default=None, max_length=1000)
    due_at: Optional[datetime] = None


class TeamMemberOut(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    role: str
    account_joined_at: Optional[datetime] = None
    hatch_enrolled_at: Optional[datetime] = None
    joined_team_at: datetime


class TeamAssignmentOut(BaseModel):
    id: UUID
    assignment_type: AssignmentType
    ref_id: Optional[UUID] = None
    title: str
    note: Optional[str] = None
    due_at: Optional[datetime] = None
    assigned_by: Optional[UUID] = None
    created_at: datetime
    my_completed: Optional[bool] = None
    completion_pct: Optional[float] = None
    overdue_count: Optional[int] = None


class TeamListItemOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    member_count: int
    archived_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime


class AdminTeamDetailOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    organization_id: UUID
    version: int
    filter_snapshot: Optional[dict[str, Any]] = None
    archived_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    members: list[TeamMemberOut]
    assignments: list[TeamAssignmentOut]


class RepTeamDetailOut(BaseModel):
    id: UUID
    name: str
    description: Optional[str] = None
    archived_at: Optional[datetime] = None
    membership_active: bool
    friendly_message: Optional[str] = None
    members: list[TeamMemberOut] = Field(default_factory=list)
    assignments: list[TeamAssignmentOut] = Field(default_factory=list)


class PerformanceMemberRow(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    overall_pct: Optional[float] = None
    practice_hours: Optional[float] = None
    last_practice_at: Optional[datetime] = None
    modules_completed: int = 0
    assignment_completion_pct: Optional[float] = None


class SkillBreakdownRow(BaseModel):
    skill_id: UUID
    skill_name: str
    avg_score: Optional[float] = None
    sample_size: int = 0


class TeamPerformanceOut(BaseModel):
    member_count: int
    team_avg_score: Optional[float] = None
    assignment_completion_pct: Optional[float] = None
    overdue_count: int
    members: list[PerformanceMemberRow]
    skills: list[SkillBreakdownRow]
    skills_available: bool
    weak_skills: list[str] = Field(default_factory=list)
    assignments: list[TeamAssignmentOut]


class SuggestionGroupOut(BaseModel):
    key: str
    name: str
    rationale: str
    user_ids: list[UUID]
    count: int
    ai_labeled: bool = False


class SuggestionsResponse(BaseModel):
    groups: list[SuggestionGroupOut]


class ParseFilterRequest(BaseModel):
    text: str = Field(min_length=3, max_length=500)


class ParseFilterResponse(BaseModel):
    filters: RepPickerFilters
    source: Literal["ai", "fallback"] = "ai"


class AppNotificationOut(BaseModel):
    id: UUID
    type: str
    title: str
    body: Optional[str] = None
    payload: dict[str, Any] = Field(default_factory=dict)
    deep_link: Optional[str] = None
    read_at: Optional[datetime] = None
    created_at: datetime

"""Pydantic schemas for the Work Board feature."""

from __future__ import annotations

from datetime import date, datetime
from typing import Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

WorkBoardKind = Literal[
    "manual",
    "course_unassigned",
    "scenario_unassigned",
    "course_assignment",
    "scenario_assignment",
]
WorkBoardStatus = Literal["todo", "in_progress", "check", "blocked", "done"]
WorkBoardPriority = Literal["low", "normal", "high"]


class WorkBoardAssignee(BaseModel):
    id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None


class WorkBoardItemOut(BaseModel):
    id: UUID
    kind: WorkBoardKind
    title: str
    description: Optional[str] = None
    status: WorkBoardStatus
    priority: WorkBoardPriority
    assignees: list[WorkBoardAssignee] = Field(default_factory=list)
    created_by: WorkBoardAssignee
    action_url: Optional[str] = None
    action_label: Optional[str] = None
    due_date: Optional[date] = None
    auto_generated: bool
    completed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class WorkBoardItemListResponse(BaseModel):
    items: list[WorkBoardItemOut]


class WorkBoardSummaryOut(BaseModel):
    open: int
    in_progress: int
    overdue: int
    no_owner: int
    done_this_week: int


class WorkBoardItemCreate(BaseModel):
    title: str = Field(min_length=1, max_length=512)
    description: Optional[str] = Field(default=None, max_length=4000)
    assignee_id: Optional[UUID] = None
    due_date: Optional[date] = None
    priority: WorkBoardPriority = "normal"


class WorkBoardItemUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=1, max_length=512)
    description: Optional[str] = Field(default=None, max_length=4000)
    status: Optional[WorkBoardStatus] = None
    assignee_id: Optional[UUID] = None
    due_date: Optional[date] = None
    priority: Optional[WorkBoardPriority] = None


class WorkBoardAssigneeAdd(BaseModel):
    profile_id: UUID

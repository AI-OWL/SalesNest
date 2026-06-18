"""Admin API DTOs for workspace coaching alerts."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class CoachingAlertResponse(BaseModel):
    id: UUID
    organization_id: UUID
    status: str
    severity: str
    attention_type: str
    pattern_key: str
    title: str
    summary: Optional[str] = None
    suggested_focus: Optional[str] = None
    signal_count: int = 0
    evidence: List[Dict[str, Any]] = Field(default_factory=list)
    affected_profile_ids: List[str] = Field(default_factory=list)
    providers: List[str] = Field(default_factory=list)
    course_id: Optional[UUID] = None
    generation_job_id: Optional[UUID] = None
    created_at: datetime


class CoachingAlertListResponse(BaseModel):
    alerts: List[CoachingAlertResponse]


class GenerateCourseFromAlertResponse(BaseModel):
    course_id: str
    job_id: str
    status: str
    message: str = "Course generation started"

from __future__ import annotations

from datetime import datetime
from typing import List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

JobStatus = Literal["queued", "running", "complete", "failed"]
JobSource = Literal["dna", "wizard", "file"]
JobBulkAction = Literal["retry", "cancel"]
QualityIssueType = Literal[
    "empty_module",
    "no_content_blocks",
    "course_without_modules",
    "failed_module",
    "failed_course",
]


class GenerationJobOut(BaseModel):
    id: str
    source: str
    status: str
    progress_pct: int = 0
    ticks: int = 0
    current_step: int = 1
    error: Optional[str] = None
    created_at: datetime
    duration_seconds: int = 0
    organization_id: Optional[UUID] = None
    organization_name: Optional[str] = None
    module_id: Optional[UUID] = None
    module_title: Optional[str] = None
    is_stalled: bool = False


class GenerationJobsListResponse(BaseModel):
    items: List[GenerationJobOut]
    total: int
    page: int
    limit: int


class QueueTelemetryOut(BaseModel):
    queued_count: int = 0
    running_count: int = 0
    completed_count: int = 0
    failed_count: int = 0
    stalled_count: int = 0
    dead_letter_24h: int = 0
    worker_healthy: bool = True
    worker_status: str = "healthy"
    oldest_queued_seconds: Optional[int] = None


class QualityIssueOut(BaseModel):
    id: str
    issue_type: QualityIssueType
    severity: str
    organization_id: UUID
    organization_name: str
    course_id: Optional[UUID] = None
    course_title: Optional[str] = None
    module_id: Optional[UUID] = None
    module_title: Optional[str] = None
    message: str
    detected_at: datetime


class QualityIssuesResponse(BaseModel):
    items: List[QualityIssueOut]
    total: int


class GenerationOverviewOut(BaseModel):
    telemetry: QueueTelemetryOut
    failed_jobs: int = 0
    stalled_jobs: int = 0
    quality_issues: int = 0
    active_generations: int = 0


class JobActionResponse(BaseModel):
    success: bool
    message: str
    job_id: str


class ModuleRegenerateResponse(BaseModel):
    success: bool
    message: str
    module_id: UUID


class JobBulkActionRequest(BaseModel):
    action: JobBulkAction
    job_ids: List[str] = Field(min_length=1, max_length=100)


class JobBulkActionResult(BaseModel):
    job_id: str
    success: bool
    message: str


class JobBulkActionResponse(BaseModel):
    results: List[JobBulkActionResult]
    succeeded: int
    failed: int

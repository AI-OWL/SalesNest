"""HTTP / service DTOs for course video jobs."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class StartModuleVideoRequest(BaseModel):
    """Kick off render for one Hatch module, or a single lesson video."""

    force: bool = Field(
        default=False,
        description="If true, start a new job even when a succeeded video already exists.",
    )
    source_block_id: Optional[UUID] = Field(
        default=None,
        description="Theory/read block this video belongs to. When set, only that lesson is rendered.",
    )
    block_id: Optional[UUID] = Field(
        default=None,
        description="Current screen block (lesson_video or theory). Used to infer source_block_id.",
    )


class CourseVideoJobResponse(BaseModel):
    id: UUID
    organization_id: UUID
    course_id: UUID
    module_id: UUID
    status: str
    step_label: Optional[str] = None
    progress_pct: int = 0
    error_detail: Optional[str] = None
    video_url: Optional[str] = None
    storage_key: Optional[str] = None
    duration_seconds: Optional[float] = None
    content_block_id: Optional[UUID] = None
    scene_count: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None

    model_config = {"from_attributes": True}


class StartModuleVideoResponse(BaseModel):
    """One or more per-lesson jobs created/reused for a module."""

    jobs: list[CourseVideoJobResponse]
    enqueued: int
    # First job echoed for older clients that expected a single CourseVideoJobResponse shape.
    id: UUID
    organization_id: UUID
    course_id: UUID
    module_id: UUID
    status: str
    step_label: Optional[str] = None
    progress_pct: int = 0
    error_detail: Optional[str] = None
    video_url: Optional[str] = None
    storage_key: Optional[str] = None
    duration_seconds: Optional[float] = None
    content_block_id: Optional[UUID] = None
    scene_count: Optional[int] = None
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None


class CourseVideoJobListResponse(BaseModel):
    jobs: list[CourseVideoJobResponse]


class StartCourseVideosRequest(BaseModel):
    """Kick off renders for all (or missing) modules on a course."""

    force: bool = Field(
        default=False,
        description="If true, regenerate even when a lesson video already exists.",
    )
    only_missing: bool = Field(
        default=True,
        description="When force=false, only enqueue modules without a playable video.",
    )


class CourseVideoStatusResponse(BaseModel):
    course_id: UUID
    modules_total: int
    modules_with_video: int
    modules_in_progress: int
    modules_missing_video: int
    lessons_total: int = 0
    lessons_with_video: int = 0
    lessons_missing_video: int = 0
    jobs_in_progress: int = 0


class CourseVideoEnqueueResponse(BaseModel):
    course_id: UUID
    jobs: list[CourseVideoJobResponse]
    enqueued: int
    skipped: int
    failed: int
    modules_missing_video: int


class CourseVideoScriptPreviewResponse(BaseModel):
    """Debug / admin: show LLM scene JSON without rendering."""

    script: dict[str, Any]

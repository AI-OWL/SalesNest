"""Response models for mock course seed endpoints."""

from __future__ import annotations

from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class MockCourseSeedResponse(BaseModel):
    course_id: UUID
    module_ids: List[UUID] = Field(default_factory=list)
    block_flow: List[str] = Field(default_factory=list)
    replaced_existing: bool = False


class MockCourseDeleteResponse(BaseModel):
    deleted: bool
    course_id: Optional[UUID] = None
    courses_removed: int = 0

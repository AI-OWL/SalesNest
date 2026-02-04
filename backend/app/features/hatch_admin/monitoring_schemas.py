"""
Hatch Admin Monitoring Schemas - Pydantic DTOs for rep progress monitoring
"""

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class ModuleProgressSummary(BaseModel):
    module_id: UUID
    module_title: str
    order_index: int
    status: str
    blocks_completed: int = 0
    blocks_total: int = 0
    milestone_call_passed: Optional[bool] = None
    assessment_quiz_passed: Optional[bool] = None
    time_spent_seconds: int = 0


class RepProgressSummary(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_status: str
    enrolled_at: datetime
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0


class RepDetailedProgress(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    enrollment_id: UUID
    enrollment_status: str
    enrolled_at: datetime
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None
    graduated_at: Optional[datetime] = None
    modules: list[ModuleProgressSummary] = []
    completed_modules: int = 0
    total_modules: int = 0
    progress_percent: float = 0.0
    total_time_spent_seconds: int = 0


class AllRepsProgressResponse(BaseModel):
    reps: list[RepProgressSummary] = []
    total_enrolled: int = 0
    total_completed: int = 0
    total_graduated: int = 0

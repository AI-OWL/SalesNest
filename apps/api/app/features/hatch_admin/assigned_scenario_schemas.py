"""Admin Training Hub scenario create / assign DTOs."""

from datetime import datetime
from typing import List, Optional
from uuid import UUID

from pydantic import BaseModel, Field

from app.features.playground.schemas import PlaygroundConfirmedScenario
from app.voice.training_call_type import CallTypeLiteral


class AssignedScenarioAssignee(BaseModel):
    user_id: UUID
    full_name: Optional[str] = None
    email: Optional[str] = None
    completed: bool = False
    best_score: Optional[float] = None


class AssignedScenarioRow(BaseModel):
    id: UUID
    title: str
    description: Optional[str] = None
    difficulty: str
    persona_name: str
    is_active: bool
    created_at: datetime
    assignees: List[AssignedScenarioAssignee] = Field(default_factory=list)
    persona_disc_type: Optional[str] = None
    persona_industry: Optional[str] = None
    persona_tone: Optional[str] = None
    persona_gender: Optional[str] = None
    background: Optional[str] = None
    objection_patterns: List[str] = Field(default_factory=list)
    opening_line: Optional[str] = None
    situation_brief: Optional[str] = None
    practice_prompt: Optional[str] = None
    user_notes: Optional[str] = None
    generated_from: Optional[str] = None  # call | drill | unit for auto-generated roleplays
    overdue: bool = False
    call_type: Optional[str] = None
    source_scenario_id: Optional[str] = None  # set when copied to assign one call type


class AssignedScenarioListResponse(BaseModel):
    scenarios: List[AssignedScenarioRow] = Field(default_factory=list)


class TrainingScenarioStartersResponse(BaseModel):
    starters: List[str] = Field(default_factory=list)


class CreateAssignedScenarioRequest(BaseModel):
    confirmed_scenario: PlaygroundConfirmedScenario
    assignee_ids: List[UUID] = Field(default_factory=list, max_length=200)
    call_type: Optional[CallTypeLiteral] = None


class CreateAssignedScenarioResponse(BaseModel):
    scenario: AssignedScenarioRow


class AssignedScenarioDetailResponse(BaseModel):
    scenario: AssignedScenarioRow


class UpdateAssignedScenarioAssigneesRequest(BaseModel):
    assignee_ids: List[UUID] = Field(..., min_length=1, max_length=200)
    call_type: Optional[CallTypeLiteral] = None


class ScenarioPracticeMember(BaseModel):
    user_id: UUID
    completed: bool = False
    best_score: Optional[float] = None


class ScenarioPracticeStatusResponse(BaseModel):
    scenario_id: str
    assigned_user_ids: List[UUID] = Field(default_factory=list)
    members: List[ScenarioPracticeMember] = Field(default_factory=list)

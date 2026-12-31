"""
Playground Schemas - Pydantic DTOs for playground endpoints
"""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field

from app.features.playground.dna_focus import PlaygroundFocusArea
from app.voice.call_setup import (
    CallDirectionLiteral,
    CallScopeLiteral,
    CallSetupConfig,
    DifficultyLiteral,
    GenderLiteral,
    MoodLiteral,
    PersonalityLiteral,
    SituationLiteral,
)


class PersonaSummary(BaseModel):
    name: str
    disc_type: Optional[str] = None

    class Config:
        from_attributes = True


class PlaygroundScenarioResponse(BaseModel):
    id: str
    title: str
    description: Optional[str] = None
    difficulty: str = "medium"
    tags: List[str] = Field(default_factory=list)
    persona_name: str
    persona_disc_type: Optional[str] = None
    sort_order: int = 0
    created_at: datetime
    estimated_duration_minutes: Optional[int] = None
    opening_line: Optional[str] = None
    situation_brief: Optional[str] = None
    source: Optional[str] = Field(
        None,
        description="predefined = Training Hub catalog (slug id); omit for AI/org cards.",
    )
    completed: bool = False
    best_score: Optional[float] = None
    focus_ids: List[str] = Field(default_factory=list)

    class Config:
        from_attributes = True


class PlaygroundScenariosListResponse(BaseModel):
    scenarios: List[PlaygroundScenarioResponse]
    has_company_dna: bool = False
    hub_id: Optional[str] = Field(
        None,
        description="Resolved Training Hub vertical (automobile, real-estate, …).",
    )
    focus_areas: List[PlaygroundFocusArea] = Field(default_factory=list)


class PlaygroundStartRequest(BaseModel):
    scenario_id: Optional[str] = None
    custom_prompt: Optional[str] = Field(None, max_length=2000)
    call_direction: CallDirectionLiteral = "outbound"
    training_case: Literal["worst_case", "typical", "best_case"] = "typical"
    difficulty: Optional[DifficultyLiteral] = None
    customer_personality: Optional[PersonalityLiteral] = None
    customer_gender: Optional[GenderLiteral] = None
    customer_mood: Optional[MoodLiteral] = None
    situation: Optional[SituationLiteral] = None
    ambient_setting: Optional[str] = Field(
        None,
        max_length=32,
        description="Situation / emotion mode: at_work, driving, rushed, at_home, gym, quiet, coffee_shop, airport.",
    )
    ambient_enabled: Optional[bool] = None
    ambient_layers: Optional[List[str]] = None
    ringtone_enabled: Optional[bool] = None
    call_scope: Optional[CallScopeLiteral] = None
    call_setup: Optional[CallSetupConfig] = None
    confirmed_scenario: Optional["PlaygroundConfirmedScenario"] = None
    dna_focus_id: Optional[str] = Field(
        None,
        max_length=64,
        description="Training Hub DNA focus chip id to emphasize during the call.",
    )


class PlaygroundConfirmedScenario(BaseModel):
    """User-reviewed scenario from text or document extraction."""

    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = Field(None, max_length=4000)
    persona_name: str = Field(..., min_length=1, max_length=120)
    persona_disc_type: Optional[Literal["D", "I", "S", "C"]] = None
    difficulty: str = Field(default="medium", max_length=32)
    opening_line: Optional[str] = Field(None, max_length=2000)
    situation_brief: Optional[str] = Field(None, max_length=8000)
    objection_patterns: List[str] = Field(default_factory=list, max_length=12)
    user_notes: Optional[str] = Field(None, max_length=4000)
    document_summary: Optional[str] = Field(None, max_length=4000)
    practice_prompt: str = Field(..., min_length=10, max_length=8000)
    system_prompt: Optional[str] = Field(None, max_length=32000)
    background: Optional[str] = Field(None, max_length=8000)
    tone: Optional[str] = Field(None, max_length=500)
    gender: Optional[str] = Field(None, max_length=32)
    industry: Optional[str] = Field(None, max_length=200)
    source: Optional[str] = Field(None, max_length=32)


class PlaygroundScenarioDraftResponse(BaseModel):
    title: str
    description: Optional[str] = None
    persona_name: str
    persona_disc_type: Optional[str] = None
    difficulty: str = "medium"
    tags: List[str] = Field(default_factory=list)
    opening_line: Optional[str] = None
    situation_brief: Optional[str] = None
    objection_patterns: List[str] = Field(default_factory=list)
    user_notes: Optional[str] = None
    document_summary: Optional[str] = None
    practice_prompt: str
    system_prompt: Optional[str] = None
    background: Optional[str] = None
    tone: Optional[str] = None
    gender: Optional[str] = None
    industry: Optional[str] = None
    source: str = "text"
    filename: Optional[str] = None


class PlaygroundScenarioDraftListResponse(BaseModel):
    """One or more reviewable drafts from text and/or an uploaded document."""

    drafts: List[PlaygroundScenarioDraftResponse] = Field(default_factory=list)
    filename: Optional[str] = None


PlaygroundStartRequest.model_rebuild()


class PlaygroundStartResponse(BaseModel):
    session_id: str
    persona_name: str


class RoleplayGuidelinesResponse(BaseModel):
    guidelines: List[str] = Field(default_factory=list)


class RoleplayGuidelinesUpdate(BaseModel):
    guidelines: List[str] = Field(default_factory=list, max_length=30)

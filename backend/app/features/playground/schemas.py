"""
Playground Schemas - Pydantic DTOs for playground endpoints
"""

from datetime import datetime
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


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

    class Config:
        from_attributes = True


class PlaygroundScenariosListResponse(BaseModel):
    scenarios: List[PlaygroundScenarioResponse]
    has_company_dna: bool = False
    hub_id: str = Field(
        "real-estate",
        description="Training Hub vertical id from signup/profile (matches frontend catalog ids).",
    )


class PlaygroundStartRequest(BaseModel):
    scenario_id: Optional[str] = None
    custom_prompt: Optional[str] = Field(None, max_length=2000)
    call_direction: Literal["inbound", "outbound"] = "outbound"
    training_case: Literal["worst_case", "typical", "best_case"] = "typical"


class PlaygroundStartResponse(BaseModel):
    session_id: str
    persona_name: str

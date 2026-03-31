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

    class Config:
        from_attributes = True


class PlaygroundScenariosListResponse(BaseModel):
    scenarios: List[PlaygroundScenarioResponse]
    has_company_dna: bool = False


class PlaygroundStartRequest(BaseModel):
    scenario_id: Optional[str] = None
    custom_prompt: Optional[str] = Field(None, max_length=2000)
    call_direction: Literal["inbound", "outbound"] = "outbound"
    training_case: Literal["worst_case", "typical", "best_case"] = "typical"


class PlaygroundStartResponse(BaseModel):
    session_id: str
    persona_name: str

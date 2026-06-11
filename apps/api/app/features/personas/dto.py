"""
Personas Data Transfer Objects (DTOs)
"""

from datetime import datetime
from typing import Any, Dict, List, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class PersonaCreate(BaseModel):
    """Schema for creating a new persona"""

    name: str = Field(..., min_length=1, max_length=200)
    industry: str = Field(..., min_length=1)
    disc_type: str = Field(..., pattern="^[DISC]$")
    gender: Optional[str] = Field(None, pattern="^(male|female|non-binary)$")
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: List[str] = Field(default_factory=list)
    background: Optional[str] = None
    system_prompt: str = Field(..., min_length=1)
    is_active: bool = True
    big5_traits: Optional[Dict[str, float]] = Field(
        None, description="Optional OCEAN-style scores 0–100 for voice mapping"
    )
    vad_valence: Optional[float] = Field(None, description="0–1 emotional valence for TTS layer")
    vad_arousal: Optional[float] = None
    vad_dominance: Optional[float] = None
    dominant_emotion: Optional[str] = None


class PersonaResponse(BaseModel):
    """Schema for persona response"""

    id: UUID
    name: str
    industry: str
    disc_type: str
    personality_type_16: Optional[str] = Field(
        None, description="16 personality type (e.g., ENTJ-A, INFP-T)"
    )
    persona_cluster: Optional[str] = Field(
        None, description="Persona cluster: Strategist, Explorer, Supporter, Doer"
    )
    big5_traits: Optional[Dict[str, float]] = Field(
        None, description="Big 5 trait scores (0-100 each)"
    )
    source_lead_id: Optional[str] = Field(
        None, description="ID of lead this persona was generated from"
    )
    gender: Optional[str] = None
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: List[str] = []
    background: Optional[str] = None
    system_prompt: str
    is_active: bool
    created_at: datetime
    updated_at: datetime
    vad_valence: Optional[float] = Field(None, description="Social-derived valence 0–1")
    vad_arousal: Optional[float] = None
    vad_dominance: Optional[float] = None
    dominant_emotion: Optional[str] = None
    emotion_trajectory: Optional[List[Dict[str, Any]]] = None

    class Config:
        from_attributes = True


class PersonaUpdate(BaseModel):
    """Schema for updating a persona"""

    name: Optional[str] = Field(None, min_length=1, max_length=200)
    industry: Optional[str] = None
    disc_type: Optional[str] = Field(None, pattern="^[DISC]$")
    gender: Optional[str] = Field(None, pattern="^(male|female|non-binary)$")
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: Optional[List[str]] = None
    background: Optional[str] = None
    system_prompt: Optional[str] = None
    is_active: Optional[bool] = None


class PersonaResearchRequest(BaseModel):
    """Schema for persona research request"""

    name: str = Field(
        ...,
        min_length=1,
        max_length=200,
        description="Full name of the person to research",
    )


class PublicProfile(BaseModel):
    """Schema for public profile information"""

    type: str = Field(..., description="Type of profile (e.g., LinkedIn, GitHub, Twitter)")
    url: str = Field(..., description="URL of the profile")


class PersonaResearchResponse(BaseModel):
    """Schema for persona research response from web scraping"""

    full_name: str = Field(default="", description="Full name of the person")
    headline_or_title: str = Field(default="", description="Current headline or job title")
    current_roles: List[str] = Field(
        default_factory=list, description="List of current roles/positions"
    )
    past_roles: List[str] = Field(default_factory=list, description="List of past roles/positions")
    education: List[str] = Field(
        default_factory=list, description="List of educational institutions/degrees"
    )
    skills: List[str] = Field(default_factory=list, description="List of skills")
    notable_public_projects: List[str] = Field(
        default_factory=list, description="List of notable public projects"
    )
    public_profiles: List[PublicProfile] = Field(
        default_factory=list, description="List of public profile URLs"
    )
    disclaimer: str = Field(default="", description="Disclaimer about data source")


class PersonaResearchErrorResponse(BaseModel):
    """Schema for persona research error response"""

    error: str = Field(..., description="Error code")
    message: str = Field(..., description="Error message")

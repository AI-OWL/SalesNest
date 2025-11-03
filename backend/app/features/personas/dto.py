"""
Personas Data Transfer Objects (DTOs)
"""
from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime


class PersonaCreate(BaseModel):
    """Schema for creating a new persona"""

    name: str = Field(..., min_length=1, max_length=100)
    industry: str = Field(..., min_length=1)
    disc_type: str = Field(..., pattern="^[DISC]$")
    gender: Optional[str] = Field(None, pattern="^(male|female|non-binary)$")
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: List[str] = Field(default_factory=list)
    background: Optional[str] = None


class PersonaResponse(BaseModel):
    """Schema for persona response"""

    id: str
    name: str
    industry: str
    disc_type: str
    gender: Optional[str] = None
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: List[str] = []
    background: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True

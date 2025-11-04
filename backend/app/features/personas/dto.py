"""
Personas Data Transfer Objects (DTOs)
"""
from pydantic import BaseModel, Field, UUID4
from typing import Optional, List
from datetime import datetime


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


class PersonaResponse(BaseModel):
    """Schema for persona response"""
    id: UUID4
    name: str
    industry: str
    disc_type: str
    gender: Optional[str] = None
    age_range: Optional[str] = None
    tone: Optional[str] = None
    objection_patterns: List[str] = []
    background: Optional[str] = None
    system_prompt: str
    is_active: bool
    created_at: datetime
    updated_at: datetime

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

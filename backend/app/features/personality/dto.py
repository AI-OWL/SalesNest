"""
Personality Profiling Data Transfer Objects (DTOs)

Schemas for personality profiling requests and responses.
"""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class EnrichmentStatus(str, Enum):
    """Status of personality enrichment"""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"


class BigFiveScores(BaseModel):
    """Big Five personality trait scores (0-100 scale)"""

    openness: Optional[float] = Field(None, ge=0, le=100)
    conscientiousness: Optional[float] = Field(None, ge=0, le=100)
    extraversion: Optional[float] = Field(None, ge=0, le=100)
    agreeableness: Optional[float] = Field(None, ge=0, le=100)
    neuroticism: Optional[float] = Field(
        None, ge=0, le=100
    )  # Emotional stability (inverted)


class PersonalityProfileResponse(BaseModel):
    """Personality profile response"""

    id: UUID
    lead_id: UUID

    # Big Five scores
    big_five: Optional[BigFiveScores] = None

    # 16 Personalities classification
    personality_type: Optional[str] = None  # e.g., "INTJ-A"
    personality_type_name: Optional[str] = None  # e.g., "The Architect"
    personality_type_description: Optional[str] = None

    # Confidence scores
    big_five_confidence: Optional[float] = Field(None, ge=0, le=1)
    personality_type_confidence: Optional[float] = Field(None, ge=0, le=1)

    # Status
    enrichment_status: EnrichmentStatus
    enrichment_error: Optional[str] = None

    # Metadata
    raw_analysis: Optional[Dict[str, Any]] = None
    evidence: Optional[Dict[str, Any]] = None

    # Timestamps
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class PersonalityProfileCreate(BaseModel):
    """Create personality profile request"""

    lead_id: UUID
    big_five: Optional[BigFiveScores] = None
    personality_type: Optional[str] = None
    personality_type_name: Optional[str] = None
    personality_type_description: Optional[str] = None
    big_five_confidence: Optional[float] = None
    personality_type_confidence: Optional[float] = None
    raw_analysis: Optional[Dict[str, Any]] = None
    evidence: Optional[Dict[str, Any]] = None


class PersonalityProfileUpdate(BaseModel):
    """Update personality profile request"""

    big_five: Optional[BigFiveScores] = None
    personality_type: Optional[str] = None
    personality_type_name: Optional[str] = None
    personality_type_description: Optional[str] = None
    big_five_confidence: Optional[float] = None
    personality_type_confidence: Optional[float] = None
    enrichment_status: Optional[EnrichmentStatus] = None
    enrichment_error: Optional[str] = None
    raw_analysis: Optional[Dict[str, Any]] = None
    evidence: Optional[Dict[str, Any]] = None

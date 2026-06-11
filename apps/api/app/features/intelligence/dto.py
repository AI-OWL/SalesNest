"""
Lead Intelligence Data Transfer Objects (DTOs)

Comprehensive schemas for lead management, scouting reports, and research workflows.
"""

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field

# ============================================================================
# Enums
# ============================================================================


class EnrichmentStatus(str, Enum):
    """Status of lead enrichment/research"""

    PENDING = "pending"
    IN_PROGRESS = "in_progress"
    COMPLETED = "completed"
    FAILED = "failed"


class LeadSource(str, Enum):
    """Source of the lead"""

    MANUAL = "manual"
    HUBSPOT = "hubspot"
    SALESFORCE = "salesforce"
    PIPEDRIVE = "pipedrive"
    ZOHO = "zoho"
    CSV_IMPORT = "csv_import"
    AI_PRACTICE = "ai_practice"


class DISCType(str, Enum):
    """DISC personality types"""

    D = "D"  # Dominant
    I = "I"  # Influential
    S = "S"  # Steady
    C = "C"  # Conscientious


# ============================================================================
# Lead DTOs
# ============================================================================


class LeadCreate(BaseModel):
    """Schema for creating a new lead"""

    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    email: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=50)
    company_name: Optional[str] = Field(None, max_length=255)
    job_title: Optional[str] = Field(None, max_length=255)
    linkedin_url: Optional[str] = None
    website: Optional[str] = None
    source: LeadSource = LeadSource.MANUAL
    source_id: Optional[str] = None


class LeadUpdate(BaseModel):
    """Schema for updating a lead"""

    first_name: Optional[str] = Field(None, max_length=100)
    last_name: Optional[str] = Field(None, max_length=100)
    email: Optional[str] = Field(None, max_length=255)
    phone: Optional[str] = Field(None, max_length=50)
    company_name: Optional[str] = Field(None, max_length=255)
    job_title: Optional[str] = Field(None, max_length=255)
    linkedin_url: Optional[str] = None
    website: Optional[str] = None


class LeadResponse(BaseModel):
    """Schema for lead response"""

    id: UUID
    user_id: UUID
    organization_id: Optional[UUID] = None

    # Basic info
    first_name: Optional[str] = None
    last_name: Optional[str] = None
    full_name: str  # Computed property
    email: Optional[str] = None
    phone: Optional[str] = None
    company_name: Optional[str] = None
    job_title: Optional[str] = None
    linkedin_url: Optional[str] = None
    website: Optional[str] = None

    # Source
    source: str
    source_id: Optional[str] = None

    # Status
    enrichment_status: str
    has_scouting_report: bool = False

    # Timestamps
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class LeadListResponse(BaseModel):
    """Schema for paginated lead list"""

    leads: List[LeadResponse]
    total: int
    page: int
    per_page: int


# ============================================================================
# Scouting Report Components
# ============================================================================


class CareerEntry(BaseModel):
    """A single career history entry"""

    title: Optional[str] = None
    company: Optional[str] = None
    start_date: Optional[str] = None
    end_date: Optional[str] = None
    description: Optional[str] = None
    source_url: Optional[str] = None


class EducationEntry(BaseModel):
    """A single education entry"""

    school: Optional[str] = None
    degree: Optional[str] = None
    field: Optional[str] = None
    year: Optional[str] = None
    description: Optional[str] = None
    source_url: Optional[str] = None


class SocialProfile(BaseModel):
    """A social media profile"""

    platform: str
    url: str
    username: Optional[str] = None
    verified: bool = False


class ProfessionalBackground(BaseModel):
    """Professional background section of scouting report"""

    current_role: Optional[str] = None
    current_company: Optional[str] = None
    years_experience: Optional[int] = None
    career_history: List[CareerEntry] = Field(default_factory=list)
    education: List[EducationEntry] = Field(default_factory=list)
    skills: List[str] = Field(default_factory=list)
    certifications: List[str] = Field(default_factory=list)
    confidence: float = 0.0


class PersonalityProfile(BaseModel):
    """Personality analysis section of scouting report"""

    predicted_disc_type: Optional[str] = (
        None  # Full description like "Primary Conscientious (C) with Dominant traits"
    )
    disc_confidence: float = 0.0
    communication_style: Optional[str] = None
    decision_making_style: Optional[str] = None
    values: List[str] = Field(default_factory=list)
    interests: List[str] = Field(default_factory=list)
    evidence: List[str] = Field(default_factory=list)  # Evidence supporting the assessment


class ConversationStarters(BaseModel):
    """Conversation starters and insights for sales prep"""

    recent_news: List[str] = Field(default_factory=list)
    shared_interests: List[str] = Field(default_factory=list)
    pain_points: List[str] = Field(default_factory=list)
    topics_to_avoid: List[str] = Field(default_factory=list)
    ice_breakers: List[str] = Field(default_factory=list)


# ============================================================================
# Scouting Report DTOs
# ============================================================================


class ScoutingReportResponse(BaseModel):
    """Full scouting report response"""

    id: UUID
    lead_id: UUID

    # Structured data sections
    professional: ProfessionalBackground
    personality: PersonalityProfile
    conversation: ConversationStarters
    social_profiles: Dict[str, str] = Field(default_factory=dict)  # platform -> url

    # AI-generated narrative
    executive_summary: Optional[str] = None
    recommended_approach: Optional[str] = None
    communication_tips: List[str] = Field(default_factory=list)

    # Metadata
    confidence_score: float = 0.0
    data_sources: List[str] = Field(default_factory=list)
    researched_at: datetime
    cost_cents: int = 0
    research_duration_ms: Optional[int] = None

    class Config:
        from_attributes = True


class ScoutingReportSummary(BaseModel):
    """Brief summary of a scouting report (for list views)"""

    id: UUID
    lead_id: UUID
    predicted_disc_type: Optional[str] = None
    confidence_score: float = 0.0
    executive_summary: Optional[str] = None
    researched_at: datetime


# ============================================================================
# Research Request/Response DTOs
# ============================================================================


class SocialResearchRequest(BaseModel):
    """Optional seeds for social aggregation + research mode after social pipeline."""

    mode: str = Field(default="deep", description="Research depth: light or deep")
    location: Optional[str] = None
    age: Optional[int] = Field(default=None, ge=0, le=120)
    twitter_handle: Optional[str] = None
    instagram_handle: Optional[str] = None


class ResearchRequest(BaseModel):
    """Request to start research on a lead"""

    mode: Literal["light", "deep"] = "light"
    force_refresh: bool = False  # Ignore cache and re-research


class ResearchStatusResponse(BaseModel):
    """Status of an ongoing research job"""

    lead_id: UUID
    status: EnrichmentStatus
    progress_percent: int = 0
    current_agent: Optional[str] = None
    agents_completed: int = 0
    agents_total: int = 0
    started_at: Optional[datetime] = None
    estimated_completion: Optional[datetime] = None


class ResearchProgressEvent(BaseModel):
    """SSE event for real-time research progress"""

    event_type: str  # 'plan', 'agent_start', 'agent_complete', 'tool_call', 'knowledge', 'error', 'complete'
    agent_name: Optional[str] = None
    message: Optional[str] = None
    data: Optional[Dict[str, Any]] = None
    timestamp: datetime = Field(default_factory=datetime.utcnow)


# ============================================================================
# Knowledge Base DTOs (for internal use)
# ============================================================================


class KnowledgeEntryDTO(BaseModel):
    """A single knowledge entry discovered during research"""

    category: str  # 'professional', 'social', 'news', 'personality', 'contact'
    key: str
    value: Any
    confidence: float = 0.5
    source_url: Optional[str] = None
    source_type: str = "inference"  # 'search', 'webpage', 'inference'
    timestamp: datetime = Field(default_factory=datetime.utcnow)


class AgentTaskDTO(BaseModel):
    """A task for a research agent"""

    name: str
    focus: str
    prompt: str
    depends_on: List[str] = Field(default_factory=list)


class ResearchPlanDTO(BaseModel):
    """Plan created by the orchestrator"""

    summary: str
    agents: List[AgentTaskDTO]
    estimated_cost_cents: int = 0
    estimated_duration_seconds: int = 0


# ============================================================================
# Bulk Operations
# ============================================================================


class BatchLeadResponse(BaseModel):
    """Response for batch lead retrieval by IDs"""

    leads: Dict[str, LeadResponse]
    not_found: List[str] = Field(default_factory=list)


class BulkLeadCreate(BaseModel):
    """Schema for bulk lead creation (CSV import)"""

    leads: List[LeadCreate]


class BulkLeadResponse(BaseModel):
    """Response for bulk lead creation"""

    created: int
    failed: int
    errors: List[Dict[str, str]] = Field(default_factory=list)

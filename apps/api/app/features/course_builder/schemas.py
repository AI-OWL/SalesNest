"""Pydantic contracts for the RAG course builder."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field, HttpUrl, field_validator

GroundingMode = Literal["closed_book", "hybrid", "open_web"]
CourseStatus = Literal["draft", "generating", "in_review", "published"]
IngestionStatus = Literal["queued", "chunking", "embedding", "ready", "failed"]
ApprovalStatus = Literal["pending", "approved", "needs_edit"]
ConnectorProvider = Literal[
    "google_drive", "notion", "confluence", "sharepoint", "salesforce", "gong"
]
ConnectorStatus = Literal["connected", "expired", "disconnected"]
TargetType = Literal["team", "user"]
NotifyChannel = Literal["in_app", "email", "slack"]
AudienceLevel = Literal["beginner", "intermediate", "advanced"]


class Citation(BaseModel):
    chunk_id: str
    source_title: str
    quote: str
    locator: str = ""


class CourseScope(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    goal: str = Field(..., min_length=8, max_length=800)
    audience: AudienceLevel = "intermediate"
    audience_custom: Optional[str] = Field(default=None, max_length=120)
    prerequisites: List[str] = Field(default_factory=list)
    must_include: List[str] = Field(default_factory=list)
    out_of_scope: List[str] = Field(default_factory=list)
    duration_minutes: int = Field(default=60, ge=15, le=180)
    module_count: int = Field(default=5, ge=1, le=20)


class GroundingConfig(BaseModel):
    grounding_mode: GroundingMode = "hybrid"
    allowed_domains: List[str] = Field(default_factory=list)
    blocked_domains: List[str] = Field(default_factory=list)
    recency: Literal["evergreen", "current_year"] = "current_year"
    require_citations: bool = True


class MediaConfig(BaseModel):
    visual_style: Literal[
        "clean_technical", "minimal_editorial", "corporate_branded", "illustrated"
    ] = "clean_technical"
    diagrams: bool = True
    images: bool = True
    quizzes: bool = True
    labs: bool = False
    pause_for_review: bool = True
    brand_name: Optional[str] = Field(default=None, max_length=120)
    brand_notes: Optional[str] = Field(default=None, max_length=400)


class CourseDraftCreate(CourseScope):
    pass


class CourseDraftUpdate(BaseModel):
    scope: Optional[CourseScope] = None
    grounding: Optional[GroundingConfig] = None
    media: Optional[MediaConfig] = None


class CourseDraftOut(BaseModel):
    id: UUID
    title: str
    status: CourseStatus
    grounding_mode: GroundingMode
    scope: Dict[str, Any]
    media: Dict[str, Any]
    brand: Dict[str, Any]
    citation_coverage: float = 0
    indexed_chunk_count: int = 0
    ready_source_count: int = 0
    failed_source_count: int = 0


class SourceOut(BaseModel):
    id: UUID
    course_draft_id: UUID
    source_type: str
    provider: Optional[str] = None
    title: str
    mime_type: Optional[str] = None
    ingestion_status: IngestionStatus
    chunk_count: int
    checksum: Optional[str] = None
    error_message: Optional[str] = None


class UrlSourceCreate(BaseModel):
    course_draft_id: UUID
    url: str = Field(..., min_length=8, max_length=2000)
    allowed_domains: List[str] = Field(default_factory=list)
    blocked_domains: List[str] = Field(default_factory=list)


class ConnectorOut(BaseModel):
    provider: ConnectorProvider
    status: ConnectorStatus
    last_synced_at: Optional[datetime] = None
    live_oauth: bool = False
    message: Optional[str] = None


class ConnectorItemOut(BaseModel):
    external_id: str
    title: str
    mime_type: Optional[str] = None
    modified_at: Optional[str] = None
    url: Optional[str] = None


class ConnectorImportCreate(BaseModel):
    course_draft_id: UUID
    items: List[ConnectorItemOut] = Field(..., min_length=1)
    cancelled: bool = False


class ConnectorOAuthStartOut(BaseModel):
    provider: ConnectorProvider
    url: Optional[str] = None
    status: ConnectorStatus
    message: Optional[str] = None


class QuizItem(BaseModel):
    prompt: str
    choices: List[str] = Field(default_factory=list)
    correct_index: int = 0
    explanation: str = ""


class ObjectionDrill(BaseModel):
    objection: str
    response: str


class ModuleOut(BaseModel):
    id: UUID
    course_id: UUID
    order_index: int
    title: str
    sections: List[Dict[str, Any]] = Field(default_factory=list)
    key_talking_points: List[str] = Field(default_factory=list)
    objection_drills: List[Dict[str, Any]] = Field(default_factory=list)
    quiz_items: List[Dict[str, Any]] = Field(default_factory=list)
    citations: List[Citation] = Field(default_factory=list)
    approval_status: ApprovalStatus
    grounding_score: float = 0


class ModuleUpdate(BaseModel):
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    sections: Optional[List[Dict[str, Any]]] = None
    key_talking_points: Optional[List[str]] = None
    objection_drills: Optional[List[Dict[str, Any]]] = None
    quiz_items: Optional[List[Dict[str, Any]]] = None
    approval_status: Optional[ApprovalStatus] = None
    regenerate: bool = False
    extra_queries: List[str] = Field(default_factory=list)


class PublishAssignCreate(BaseModel):
    team_ids: List[UUID] = Field(default_factory=list)
    user_ids: List[UUID] = Field(default_factory=list)
    due_at: Optional[datetime] = None
    notify_channels: List[NotifyChannel] = Field(default_factory=lambda: ["in_app"])

    @field_validator("notify_channels")
    @classmethod
    def require_channel(cls, value: List[NotifyChannel]) -> List[NotifyChannel]:
        return value or ["in_app"]


class PublishAssignOut(BaseModel):
    course_id: UUID
    status: CourseStatus
    team_assignment_count: int
    user_assignment_count: int
    effective_learners_count: int
    per_target: List[Dict[str, Any]] = Field(default_factory=list)


class ReadinessOut(BaseModel):
    course_id: UUID
    indexed_chunk_count: int
    ready_source_count: int
    failed_source_count: int
    citation_coverage: float
    connector_health: List[ConnectorOut]
    selected_assignees: Dict[str, int] = Field(default_factory=dict)
    can_generate: bool
    block_reason: Optional[str] = None


class ChunkExcerptOut(BaseModel):
    chunk_id: UUID
    source_title: str
    quote: str
    locator: str
    content: str

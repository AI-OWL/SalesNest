from __future__ import annotations

from datetime import datetime
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class CreateListingBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    address: str = Field(min_length=1)
    mls_id: Optional[str] = None
    feed_source: Optional[str] = None
    upcoming_open_house_at: Optional[datetime] = None


class FactBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    field_group: str
    field_key: str = Field(min_length=1)
    field_value: str = Field(min_length=1)
    source: str
    visibility: str = "brief_visible"


class AdminOverrideBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: str
    open_house_authorized: bool
    reason: str = Field(min_length=1)


class PracticeBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    listing_id: UUID
    archetype: str
    mode: str = "live_open_house"


class VisitorNoteBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    visitor_priorities: Optional[str] = None
    liked_features: Optional[str] = None
    concerns: Optional[str] = None
    property_fit_assessment: Optional[str] = None
    questions_to_research: Optional[str] = None
    representation_status: str = "unknown"
    preferred_contact_method: str = "none"
    consented_to_next_step: bool = False
    consent_detail: Optional[str] = None


class NextStepBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    action: str = Field(min_length=1)


class FieldOut(BaseModel):
    field_group: str
    field_key: str
    label: str
    value: str
    source: str
    verified_at: Optional[datetime] = None
    visibility: str
    source_detail: Optional[str] = None


class ListingOut(BaseModel):
    id: UUID
    address: str
    mls_id: Optional[str] = None
    feed_source: Optional[str] = None
    status: str
    open_house_authorized: bool
    last_verified_at: Optional[datetime] = None
    verification_source: Optional[str] = None
    verification_current: bool
    eligible_on_last_check: bool
    action_required: Optional[str] = None
    upcoming_open_house_at: Optional[datetime] = None
    fields: list[FieldOut]


class ListingListOut(BaseModel):
    listings: list[ListingOut]


class VerificationOut(BaseModel):
    eligible: bool
    reason: str
    action_required: Optional[str] = None
    status: str
    open_house_authorized: bool
    verified_at: datetime
    listing: ListingOut


class BriefOut(BaseModel):
    id: UUID
    listing_id: UUID
    version: int
    status: str
    generated_at: datetime
    property_overview: str
    area_overview: str
    buyer_needs: str
    questions_to_verify: list[str]
    fields: list[FieldOut]
    listing: ListingOut


class ScenarioOut(BaseModel):
    id: UUID
    listing_id: UUID
    archetype: str
    paired_archetype: Optional[str] = None
    focus_dimension: Optional[str] = None
    visitor_goal: str
    surface_concern: str
    factual_answer_boundaries: list[str]
    acceptable_next_steps: list[str]
    generated_at: datetime


class ScenarioListOut(BaseModel):
    scenarios: list[ScenarioOut]


class PracticeOut(BaseModel):
    session_id: UUID
    listing_id: UUID
    mode: str
    mode_label: Optional[str] = None
    archetype: str
    brief_version_used: Optional[int] = None
    training_path: str


class DimensionScoreOut(BaseModel):
    dimension: str
    score: int
    evidence: str
    improvement: str


class ScoreOut(BaseModel):
    session_id: UUID
    mode: Optional[str] = None
    mode_label: Optional[str] = None
    archetype: str
    scores: list[DimensionScoreOut]
    weakest_dimension: str
    retry_scenario_id: UUID
    transcript: list[dict]


class SessionSummaryOut(BaseModel):
    session_id: UUID
    mode: Optional[str] = None
    mode_label: Optional[str] = None
    archetype: str
    weakest_dimension: Optional[str] = None
    started_at: datetime
    status: str


class SessionListOut(BaseModel):
    sessions: list[SessionSummaryOut]


class VisitorNoteOut(BaseModel):
    id: UUID
    listing_id: UUID
    agent_id: UUID
    visitor_priorities: Optional[str] = None
    liked_features: Optional[str] = None
    concerns: Optional[str] = None
    property_fit_assessment: Optional[str] = None
    questions_to_research: Optional[str] = None
    representation_status: str
    preferred_contact_method: str
    consented_to_next_step: bool
    consent_detail: Optional[str] = None
    created_at: datetime


class VisitorNoteListOut(BaseModel):
    notes: list[VisitorNoteOut]


class NextStepOut(BaseModel):
    id: UUID
    note_id: UUID
    action: str
    consent_detail: str


class ResearchBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    prompt: str = ""
    link: str = ""
    domain: str = "Auto"
    file_text: str = ""
    file_name: str = ""
    chat_id: str = Field(default="", max_length=64)
    library_id: str = Field(default="", max_length=64)


class DeskFileOut(BaseModel):
    id: str
    file_name: str
    chars: int
    chunks: int = 0
    status: str = "ready"


class DeskFileListOut(BaseModel):
    files: list[DeskFileOut]


class ResearchPull(BaseModel):
    kind: str
    label: str
    status: str
    detail: str


class ResearchFact(BaseModel):
    key: str
    label: str
    value: str
    origin: str
    detail: str = ""


class ResearchObjection(BaseModel):
    question: str
    answer: str
    why: str = ""
    source: str = ""
    archetype: str = ""


class ResearchPoint(BaseModel):
    point: str
    source: str = "ai"
    site: str = ""
    how_to_handle: str = ""


class ResearchInsight(BaseModel):
    category: str
    title: str
    detail: str = ""
    source: str = "ai"
    site: str = ""


class ResearchAudience(BaseModel):
    segment: str
    why: str = ""
    pitch: str = ""


class ResearchOutreach(BaseModel):
    best_channel: str = ""
    best_time: str = ""
    opener: str = ""
    voicemail: str = ""
    text_message: str = ""
    email_subject: str = ""
    email_body: str = ""
    next_step: str = ""
    discovery_questions: list[str] = []
    call_flow: list[str] = []


class ResearchSource(BaseModel):
    url: str
    host: str


class ResearchPractice(BaseModel):
    archetype: str
    label: str
    surface: str
    next_step: str


class ResearchOut(BaseModel):
    title: str
    domain: str
    overview: str
    coaching: str
    customer_use: str
    context: str
    status_detail: str
    facts: list[ResearchFact]
    questions: list[str]
    objections: list[ResearchObjection] = []
    practice: list[ResearchPractice]
    pulls: list[ResearchPull]
    pros: list[ResearchPoint] = []
    cons: list[ResearchPoint] = []
    insights: list[ResearchInsight] = []
    audiences: list[ResearchAudience] = []
    outreach: ResearchOutreach = ResearchOutreach()
    sources: list[ResearchSource] = []
    ai_status: str = "ready"
    ai_detail: str = ""


class DeskPracticeFact(BaseModel):
    label: str = Field(max_length=80)
    value: str = Field(max_length=240)


class DeskPracticeObjection(BaseModel):
    question: str = Field(max_length=180)
    answer: str = Field(default="", max_length=400)


class DeskPracticeBrief(BaseModel):
    """The brief as the rep sees it. The server turns it into a Training Hub scenario."""

    model_config = ConfigDict(extra="ignore")

    chat_id: str = Field(default="", max_length=64)
    turn_id: str = Field(default="", max_length=64)
    title: str = Field(min_length=1, max_length=200)
    domain: str = Field(default="", max_length=40)
    overview: str = Field(default="", max_length=900)
    facts: list[DeskPracticeFact] = Field(default_factory=list, max_length=30)
    pros: list[str] = Field(default_factory=list, max_length=8)
    cons: list[str] = Field(default_factory=list, max_length=8)
    audiences: list[str] = Field(default_factory=list, max_length=6)
    objections: list[DeskPracticeObjection] = Field(default_factory=list, max_length=8)
    focus: str = Field(default="", max_length=180)


class DeskPracticeBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brief: DeskPracticeBrief
    call_direction: str = Field(default="outbound", pattern="^(inbound|outbound)$")


class DeskPracticeOut(BaseModel):
    session_id: str
    persona_name: str
    training_path: str


class DeskScenarioBody(BaseModel):
    model_config = ConfigDict(extra="forbid")

    brief: DeskPracticeBrief
    assignee_ids: list[UUID] = Field(default_factory=list, max_length=200)


class DeskScenarioOut(BaseModel):
    scenario_id: str
    title: str
    assigned_count: int
    assignee_names: list[str] = []
    hub_path: str


class DeskPracticeResultOut(BaseModel):
    session_id: str
    status: str
    overall_score: Optional[int] = None
    grade: str = ""
    headline: str = ""
    summary: str = ""
    strengths: list[str] = []
    improvements: list[str] = []
    next_steps: list[str] = []
    duration_seconds: Optional[int] = None
    completed_at: Optional[datetime] = None
    results_path: str

"""Pydantic v2 schemas for structured LLM outputs (Phase 2 workplace intelligence)."""

from __future__ import annotations

from enum import Enum
from typing import List

from pydantic import BaseModel, Field


class TriageAction(str, Enum):
    CONTINUE = "continue"
    SKIP = "skip"


class PriorityLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class SeverityLevel(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"


class TriageResult(BaseModel):
    action: TriageAction
    branch: str = Field(description="Routing branch label for observability")
    priority: PriorityLevel


class PatternCluster(BaseModel):
    title: str
    summary: str
    event_ids: List[str] = Field(default_factory=list)
    supporting_quotes: List[str] = Field(default_factory=list)


class PatternMinerOutput(BaseModel):
    clusters: List[PatternCluster] = Field(default_factory=list)


class MistakeItem(BaseModel):
    error_type: str
    severity: SeverityLevel
    summary: str
    evidence_event_ids: List[str] = Field(default_factory=list)


class MistakeExtractorOutput(BaseModel):
    items: List[MistakeItem] = Field(default_factory=list)


class ProblemItem(BaseModel):
    dynamic_blocker: str
    urgency: str
    dynamic_remediation: str
    evidence_event_ids: List[str] = Field(default_factory=list)


class ProblemSpotterOutput(BaseModel):
    items: List[ProblemItem] = Field(default_factory=list)


class CurriculumProposal(BaseModel):
    module_title: str
    target_skill_gap: str
    outline_points: List[str] = Field(default_factory=list)
    required_context_dna: str = ""
    evidence_event_ids: List[str] = Field(
        default_factory=list,
        description="workplace_events.id values that support this proposal",
    )


class CurriculumDrafterOutput(BaseModel):
    proposals: List[CurriculumProposal] = Field(default_factory=list)


class PracticeLink(BaseModel):
    workplace_theme: str
    linked_module_title: str
    rationale: str
    suggested_practice_focus: str


class PracticeLinkerOutput(BaseModel):
    links: List[PracticeLink] = Field(default_factory=list)


class QualityIssue(BaseModel):
    proposal_title: str
    issue: str


class QualityCheckOutput(BaseModel):
    approved_proposals: List[CurriculumProposal] = Field(default_factory=list)
    issues: List[QualityIssue] = Field(default_factory=list)
    summary: str = ""

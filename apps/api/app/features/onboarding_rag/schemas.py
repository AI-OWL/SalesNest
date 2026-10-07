"""Pydantic DTOs for the onboarding RAG autofill API."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field, model_validator

JobStatus = Literal["pending", "extracting", "indexing", "extracting_fields", "completed", "failed"]
MapStatus = Literal["pending", "partial", "completed", "failed"]
# conflict: sources disagree; value stays empty and is never auto-filled until a human resolves it.
AutofillPolicy = Literal["auto_apply", "suggest", "skip", "conflict"]
ConflictStatus = Literal["unresolved", "resolved", "deferred"]
# unreadable_environment: format needs Docling and Docling is not active here.
# read_failed: the reader ran but produced no text (corrupt, scanned without OCR, timeout).
UnreadableReason = Literal["unreadable_environment", "read_failed"]
FreshnessValue = Literal["fresh", "unknown_age", "likely_stale", "manually_flagged"]


class UnreadableFile(BaseModel):
    filename: str
    section_id: Optional[str] = None
    status: UnreadableReason
    reason: str


class IngestResponse(BaseModel):
    job_id: str
    session_id: str
    status: JobStatus
    accepted_files: List[str] = Field(default_factory=list)
    unreadable_files: List[UnreadableFile] = Field(default_factory=list)


class DocumentSummary(BaseModel):
    filename: str
    source_type: str
    num_pages: int
    char_count: int
    extraction_backend: Optional[str] = None


class SessionDocumentItem(BaseModel):
    id: str
    filename: str
    source_type: str
    num_pages: int = 0
    char_count: int = 0
    section_id: Optional[str] = None
    extraction_backend: Optional[str] = None


class SessionDocumentsResponse(BaseModel):
    session_id: str
    documents: List[SessionDocumentItem] = Field(default_factory=list)


class JobStatusResponse(BaseModel):
    job_id: str
    session_id: str
    status: JobStatus
    tier: Optional[str] = None
    progress: int = 0
    error: Optional[str] = None
    documents: List[DocumentSummary] = Field(default_factory=list)
    stats: Dict[str, Any] = Field(default_factory=dict)
    unreadable_files: List[UnreadableFile] = Field(default_factory=list)


class AutofillSource(BaseModel):
    filename: str
    page: Optional[int] = None
    source_type: str = "document"
    document_date: Optional[str] = None


class ConflictCandidate(BaseModel):
    value: str
    sources: List[AutofillSource] = Field(default_factory=list)
    confidence: Optional[float] = None


class AutofillFieldValue(BaseModel):
    field_key: str
    step_key: str
    question_key: str
    group: str
    value: Any = None
    confidence: float = 0.0
    autofill: AutofillPolicy = "skip"
    sources: List[AutofillSource] = Field(default_factory=list)
    # Optional so maps persisted before freshness tracking still deserialize.
    extracted_at: Optional[str] = None
    source_document_date: Optional[str] = None
    freshness_topic: Optional[str] = None
    conflict_candidates: List[ConflictCandidate] = Field(default_factory=list)
    # Set when the value came from an admin's conflict resolution, not from extraction.
    human_resolved: bool = False


class AutofillMapResponse(BaseModel):
    session_id: str
    status: MapStatus
    generated_at: Optional[str] = None
    fields: Dict[str, AutofillFieldValue] = Field(default_factory=dict)
    gap_report: Optional["GapReportResponse"] = None


class GapReportSection(BaseModel):
    section_id: str
    label: str
    status: Literal["complete", "incomplete"]
    missing_fields: List[str] = Field(default_factory=list)


class FieldHealth(BaseModel):
    freshness: FreshnessValue
    confidence: float
    topic: str
    source_document_date: Optional[str] = None


class CompanyHealth(BaseModel):
    """Freshness and confidence are warnings; completeness (dna_pct) is the only gate."""

    fields_evaluated: int = 0
    freshness_pct: Optional[int] = None
    confidence_avg: Optional[int] = None
    freshness_counts: Dict[str, int] = Field(default_factory=dict)
    fields: Dict[str, FieldHealth] = Field(default_factory=dict)


class GapReportResponse(BaseModel):
    session_id: str
    job_id: Optional[str] = None
    evaluated_at: str
    overall: Literal["complete", "gaps_found"]
    sections: List[GapReportSection] = Field(default_factory=list)
    dna_pct: Optional[int] = None
    scoring_mode: Optional[str] = None
    health: Optional[CompanyHealth] = None


class ConflictItem(BaseModel):
    id: str
    field_key: str
    field_label: str
    candidates: List[ConflictCandidate]
    status: ConflictStatus
    resolved_value: Optional[str] = None
    resolution_source: Optional[Literal["candidate", "custom"]] = None
    resolved_at: Optional[str] = None
    deferred_at: Optional[str] = None
    created_at: Optional[str] = None


class ConflictListResponse(BaseModel):
    conflicts: List[ConflictItem] = Field(default_factory=list)
    unresolved_count: int = 0
    deferred_count: int = 0


class ResolveConflictRequest(BaseModel):
    """Pick one of the shown candidates, or type the correct value. Exactly one."""

    candidate_index: Optional[int] = Field(None, ge=0, le=10)
    custom_value: Optional[str] = Field(None, max_length=4000)

    @model_validator(mode="after")
    def _exactly_one(self) -> "ResolveConflictRequest":
        has_custom = bool((self.custom_value or "").strip())
        if (self.candidate_index is None) == (not has_custom):
            raise ValueError("Provide either candidate_index or custom_value")
        return self


FlagOrigin = Literal["practice_feedback", "company_information"]
FlagStatus = Literal["open", "confirmed_current", "corrected"]


class FlagOutdatedRequest(BaseModel):
    reason: str = Field(..., min_length=1, max_length=1000)
    suggested_correction: Optional[str] = Field(None, max_length=2000)
    origin: FlagOrigin = "company_information"
    scenario_id: Optional[str] = Field(None, max_length=64)

    @model_validator(mode="after")
    def _strip(self) -> "FlagOutdatedRequest":
        self.reason = self.reason.strip()
        if not self.reason:
            raise ValueError("reason is required")
        self.suggested_correction = (self.suggested_correction or "").strip() or None
        return self


class FieldFlag(BaseModel):
    id: str
    field_key: str
    field_label: str
    reason: str
    suggested_correction: Optional[str] = None
    origin: FlagOrigin
    scenario_id: Optional[str] = None
    status: FlagStatus
    flagged_by_name: Optional[str] = None
    created_at: Optional[str] = None
    resolved_at: Optional[str] = None
    resolution_note: Optional[str] = None


class FlagOutdatedResponse(BaseModel):
    flag: FieldFlag
    # False when this person already had an open flag on the field (idempotent repeat).
    created: bool
    # True only for the first open flag on a field; later flags join it without re-notifying.
    admins_notified: bool


class FieldFlagListResponse(BaseModel):
    flags: List[FieldFlag] = Field(default_factory=list)


class ResolveFlagsRequest(BaseModel):
    """The admin vouches for the field's current value; the system never edits it."""

    resolution: Literal["confirmed_current", "corrected"]
    note: Optional[str] = Field(None, max_length=1000)


class ResolveFlagsResponse(BaseModel):
    field_key: str
    closed_flags: int


class CompanyFieldOption(BaseModel):
    field_key: str
    field_label: str
    topic: str


class CompanyFieldCatalogResponse(BaseModel):
    fields: List[CompanyFieldOption] = Field(default_factory=list)


class OrgFieldHealth(BaseModel):
    field_key: str
    field_label: str
    freshness: FreshnessValue
    confidence: float
    topic: str
    source_document_date: Optional[str] = None
    value_source: str = "extraction"
    open_flags: int = 0
    latest_flag_reason: Optional[str] = None


class OrgCompanyHealthResponse(BaseModel):
    fields: Dict[str, OrgFieldHealth] = Field(default_factory=dict)
    fields_evaluated: int = 0
    freshness_pct: Optional[int] = None
    confidence_avg: Optional[int] = None
    freshness_counts: Dict[str, int] = Field(default_factory=dict)
    unresolved_conflicts: int = 0
    deferred_conflicts: int = 0


class RefreshFieldRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    field_key: str = Field(..., min_length=1, max_length=128)


class IngestTextRequest(BaseModel):
    """Optional non-file sources merged into the same corpus (notes, pre-scraped site text)."""

    session_id: str = Field(..., min_length=1, max_length=128)
    notes: Optional[str] = Field(None, max_length=120_000)
    website_text: Optional[str] = Field(None, max_length=120_000)

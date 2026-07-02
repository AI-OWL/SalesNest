"""Pydantic DTOs for the onboarding RAG autofill API."""

from __future__ import annotations

from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

JobStatus = Literal["pending", "extracting", "indexing", "extracting_fields", "completed", "failed"]
MapStatus = Literal["pending", "partial", "completed", "failed"]
AutofillPolicy = Literal["auto_apply", "suggest", "skip"]


class IngestResponse(BaseModel):
    job_id: str
    session_id: str
    status: JobStatus
    accepted_files: List[str] = Field(default_factory=list)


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


class AutofillSource(BaseModel):
    filename: str
    page: Optional[int] = None
    source_type: str = "document"


class AutofillFieldValue(BaseModel):
    field_key: str
    step_key: str
    question_key: str
    group: str
    value: Any = None
    confidence: float = 0.0
    autofill: AutofillPolicy = "skip"
    sources: List[AutofillSource] = Field(default_factory=list)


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


class GapReportResponse(BaseModel):
    session_id: str
    job_id: Optional[str] = None
    evaluated_at: str
    overall: Literal["complete", "gaps_found"]
    sections: List[GapReportSection] = Field(default_factory=list)


class RefreshFieldRequest(BaseModel):
    session_id: str = Field(..., min_length=1, max_length=128)
    field_key: str = Field(..., min_length=1, max_length=128)


class IngestTextRequest(BaseModel):
    """Optional non-file sources merged into the same corpus (notes, pre-scraped site text)."""

    session_id: str = Field(..., min_length=1, max_length=128)
    notes: Optional[str] = Field(None, max_length=120_000)
    website_text: Optional[str] = Field(None, max_length=120_000)

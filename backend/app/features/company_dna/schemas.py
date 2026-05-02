"""Pydantic models for /api/company-dna."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Dict, List, Literal, Optional
from uuid import UUID

from pydantic import BaseModel, Field


class IcpProfile(BaseModel):
    description: str = ""
    company_size: str = ""
    buyer_role: str = ""
    pain_points: List[str] = Field(default_factory=list)
    goals: List[str] = Field(default_factory=list)


class ObjectionItem(BaseModel):
    text: str = ""
    frequency: Literal["very_common", "common", "occasional"] = "occasional"
    ai_response: str = ""


class CompetitorItem(BaseModel):
    name: str = ""
    positioning: str = ""
    our_differentiator: str = ""
    intel_score: int = Field(default=0, ge=0, le=100)


class SourceFileItem(BaseModel):
    id: str
    name: str
    type: Literal["pdf", "doc", "call", "text"]
    source: Literal["upload", "hubspot", "salesforce"] = "upload"
    page_count: int = 0
    added_at: Optional[datetime] = None

    model_config = {"extra": "ignore"}


class HealthScores(BaseModel):
    overall: int = 0
    product: int = 0
    objections: int = 0
    competitors: int = 0
    icp: int = 0
    pricing: int = 0


class CompanyDnaWire(BaseModel):
    """Full DNA payload returned by GET/PATCH (workspace = organization)."""

    id: UUID
    workspace_id: UUID
    company_name: str
    industry: Optional[str] = None
    product_description: Optional[str] = None
    value_propositions: List[str] = Field(default_factory=list)
    icp: IcpProfile = Field(default_factory=IcpProfile)
    objections: List[ObjectionItem] = Field(default_factory=list)
    competitors: List[CompetitorItem] = Field(default_factory=list)
    pricing_context: Optional[str] = None
    deal_size_avg: Optional[int] = None
    sales_cycle_days: Optional[int] = None
    winning_patterns: Optional[str] = None
    call_recordings_summary: Optional[str] = None
    health_scores: HealthScores = Field(default_factory=HealthScores)
    source_files: List[Dict[str, Any]] = Field(default_factory=list)
    last_updated_at: datetime
    created_at: datetime
    # Module library: show banner when DNA newer than module generation
    dna_built_at: Optional[datetime] = None
    stale_draft_hint: bool = False


class CompanyDnaPatch(BaseModel):
    company_name: Optional[str] = None
    industry: Optional[str] = None
    product_description: Optional[str] = None
    value_propositions: Optional[List[str]] = None
    icp: Optional[IcpProfile] = None
    objections: Optional[List[ObjectionItem]] = None
    competitors: Optional[List[CompetitorItem]] = None
    pricing_context: Optional[str] = None
    deal_size_avg: Optional[int] = None
    sales_cycle_days: Optional[int] = None
    winning_patterns: Optional[str] = None
    call_recordings_summary: Optional[str] = None
    source_files: Optional[List[Dict[str, Any]]] = None


class RegenerateJobResponse(BaseModel):
    job_id: str


class AnalyzeFileResponse(BaseModel):
    company_dna: CompanyDnaWire
    extracted_sections: List[str] = Field(default_factory=list)
    new_objections_found: int = 0


class AddTextBody(BaseModel):
    text: str = Field(..., min_length=1, max_length=50000)
    label: Optional[str] = Field(None, max_length=200)


class ModuleSuggestion(BaseModel):
    title: str
    reason: str
    category: str
    ready: bool
    blocker: Optional[str] = None


class SectionUpdateBody(BaseModel):
    content: Any


def _coerce_icp(raw: Any) -> dict:
    if raw is None or raw == {}:
        return IcpProfile().model_dump()
    if isinstance(raw, dict):
        return IcpProfile.model_validate(raw).model_dump()
    return IcpProfile().model_dump()


def _coerce_objections(raw: Any) -> list:
    if not raw:
        return []
    if isinstance(raw, list):
        return [ObjectionItem.model_validate(x).model_dump() for x in raw if isinstance(x, dict)]
    return []


def _coerce_competitors(raw: Any) -> list:
    if not raw:
        return []
    if isinstance(raw, list):
        return [CompetitorItem.model_validate(x).model_dump() for x in raw if isinstance(x, dict)]
    return []


def _coerce_health(raw: Any) -> dict:
    if not raw or not isinstance(raw, dict):
        return HealthScores().model_dump()
    return HealthScores.model_validate({**HealthScores().model_dump(), **raw}).model_dump()


def _coerce_source_files(raw: Any) -> list:
    if not raw:
        return []
    out = []
    if isinstance(raw, list):
        for x in raw:
            if not isinstance(x, dict):
                continue
            try:
                item = SourceFileItem.model_validate(x)
                d = item.model_dump()
                if d.get("added_at") is None:
                    d["added_at"] = datetime.now(timezone.utc).isoformat()
                out.append(d)
            except Exception:
                out.append(x)
    return out

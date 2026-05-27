"""Workplace API JSON contracts — keep in sync with backend DTOs and MCP responses."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, Field


class WorkplaceContextPackMetadataContract(BaseModel):
    window_start: Optional[str] = None
    window_end: Optional[str] = None
    event_count: int = 0
    content_policy: str = "redacted_only"


class WorkplaceContextPackEventContract(BaseModel):
    event_id: str
    provider: str
    channel_name: str
    author_id: str
    body_redacted: str
    occurred_at: Optional[str] = None
    thread_id: Optional[str] = None


class WorkplaceContextPackContract(BaseModel):
    """Phase 2 agent/MCP context-pack (redacted only)."""

    org_id: str
    metadata: WorkplaceContextPackMetadataContract
    events: List[WorkplaceContextPackEventContract] = Field(default_factory=list)


class WorkplaceIntelligenceRunContract(BaseModel):
    id: str
    organization_id: str
    status: str
    summary_signals: Dict[str, Any] = Field(default_factory=dict)
    coaching_patterns: Dict[str, Any] = Field(default_factory=dict)
    langgraph_thread_id: Optional[str] = None
    created_at: datetime
    updated_at: datetime


class WorkplaceEventContract(BaseModel):
    """Legacy admin events list shape."""

    id: str
    organization_id: str
    connection_id: str
    provider: str
    external_id: str
    thread_id: Optional[str] = None
    channel_id: Optional[str] = None
    channel_name: Optional[str] = None
    author_email: Optional[str] = None
    author_display_name: Optional[str] = None
    event_type: str = "message"
    occurred_at: datetime
    content: Optional[str] = None
    metadata_json: Dict[str, Any] = Field(default_factory=dict)

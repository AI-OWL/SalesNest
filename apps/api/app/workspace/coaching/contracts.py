"""Coaching intelligence contracts — signals, clusters, alerts."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

CoachingPatternTag = Literal[
    "deal_loss",
    "objection_failure",
    "demo_mistake",
    "pricing_pushback",
    "client_escalation",
    "follow_up_gap",
    "competitor_loss",
    "discovery_gap",
    "closing_failure",
    "general_struggle",
]

AttentionType = Literal["needs_training", "needs_manager_attention", "compliance_issue"]
AlertStatus = Literal["pending", "approved", "dismissed", "course_generated"]


class CoachingSignalV1(BaseModel):
    """Single detected signal from a workspace message or event."""

    signal_id: str
    provider: str
    external_id: str
    pattern_tags: List[str] = Field(default_factory=list)
    severity: str = "low"
    snippet: str = ""
    channel_label: Optional[str] = None
    occurred_at: Optional[datetime] = None
    actor_external_id: Optional[str] = None
    actor_display_name: Optional[str] = None
    actor_email: Optional[str] = None
    profile_id: Optional[str] = None
    confidence: float = 0.0
    attention_type: AttentionType = "needs_training"
    metadata: Dict[str, Any] = Field(default_factory=dict)


class PatternClusterV1(BaseModel):
    """Grouped signals sharing a coaching theme."""

    pattern_key: str
    pattern_tags: List[str] = Field(default_factory=list)
    title: str
    summary: str
    suggested_focus: str
    signal_count: int = 0
    severity: str = "medium"
    attention_type: AttentionType = "needs_training"
    providers: List[str] = Field(default_factory=list)
    affected_profile_ids: List[str] = Field(default_factory=list)
    evidence: List[Dict[str, Any]] = Field(default_factory=list)
    needs_attention: bool = False
    score: float = 0.0


class CoachingAlertV1(BaseModel):
    """Admin-facing alert persisted for HITL review."""

    id: Optional[str] = None
    organization_id: str
    status: AlertStatus = "pending"
    severity: str = "medium"
    attention_type: AttentionType = "needs_training"
    pattern_key: str
    title: str
    summary: Optional[str] = None
    suggested_focus: Optional[str] = None
    signal_count: int = 0
    evidence: List[Dict[str, Any]] = Field(default_factory=list)
    affected_profile_ids: List[str] = Field(default_factory=list)
    providers: List[str] = Field(default_factory=list)
    cluster_data: Dict[str, Any] = Field(default_factory=dict)
    course_id: Optional[str] = None
    generation_job_id: Optional[str] = None
    created_at: Optional[datetime] = None

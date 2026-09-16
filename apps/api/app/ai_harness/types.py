"""Shared types for the AI engineering harness.

Core principle (Part 2): Agent Proposes, Human Disposes —
no Medium/High-risk AI output writes to a ground-truth surface without
an explicit human approval record.
"""

from __future__ import annotations

from dataclasses import dataclass, field
from datetime import datetime
from enum import Enum
from typing import Any, Optional
from uuid import UUID

from app.ai_harness.inventory import CapabilityId, RiskTier


class HumanDecision(str, Enum):
    APPROVED = "approved"
    DECLINED = "declined"
    DISMISSED = "dismissed"
    NO_ACTION = "no_action"
    SNOOZED = "snoozed"
    PENDING = "pending"


class ConfidenceBand(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"
    SUPPRESSED = "suppressed"


class CausalityMode(str, Enum):
    """Digest / narrative framing — never invent causality."""

    CORRELATION = "correlation"
    COINCIDES_WITH = "coincides_with"
    CAUSAL = "causal"  # only when trigger event + measurable before/after exist


class OutputDisposition(str, Enum):
    SHOW = "show"
    SHOW_LOW_CONFIDENCE = "show_low_confidence"
    SUPPRESS = "suppress"
    BLOCK = "block"


@dataclass(frozen=True)
class SourceCitation:
    """Machine-readable grounding trace for one generated paragraph/claim."""

    source_id: str
    source_kind: str  # e.g. company_dna, module, portfolio_metric, trigger_event
    excerpt: str = ""
    record_path: str = ""  # optional JSON pointer / field path
    tenant_id: Optional[str] = None


@dataclass(frozen=True)
class WhyExplanation:
    """Part 4 contract: specific rule/threshold that fired — never vague AI speak."""

    signal: str
    threshold: str
    observed_value: str
    plain_language: str
    rule_id: str

    def as_dict(self) -> dict[str, Any]:
        return {
            "signal": self.signal,
            "threshold": self.threshold,
            "observed_value": self.observed_value,
            "plain_language": self.plain_language,
            "rule_id": self.rule_id,
        }


@dataclass(frozen=True)
class GroundedNumber:
    """A number that came from a deterministic calculation engine — never an LLM."""

    name: str
    value: float
    unit: str
    formula_id: str
    inputs: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "value": self.value,
            "unit": self.unit,
            "formula_id": self.formula_id,
            "inputs": dict(self.inputs),
        }


@dataclass
class ApprovalRecord:
    """Logged human approval required before any write-capable AI action executes."""

    approval_id: str
    action_id: str
    capability_id: CapabilityId
    tenant_id: str
    decided_by: str
    decided_at: datetime
    decision: HumanDecision
    request_type: str
    is_bulk: bool = False
    note: Optional[str] = None
    prior_state_snapshot_id: Optional[str] = None

    def as_dict(self) -> dict[str, Any]:
        return {
            "approval_id": self.approval_id,
            "action_id": self.action_id,
            "capability_id": self.capability_id.value,
            "tenant_id": self.tenant_id,
            "decided_by": self.decided_by,
            "decided_at": self.decided_at.isoformat(),
            "decision": self.decision.value,
            "request_type": self.request_type,
            "is_bulk": self.is_bulk,
            "note": self.note,
            "prior_state_snapshot_id": self.prior_state_snapshot_id,
        }


@dataclass
class AgentDecisionLog:
    """Structured log row for every agent decision (Part 6)."""

    decision_id: str
    capability_id: CapabilityId
    tenant_id: str
    model: str
    prompt_version: str
    confidence: float
    citations: list[SourceCitation] = field(default_factory=list)
    human_decision: HumanDecision = HumanDecision.PENDING
    latency_ms: Optional[int] = None
    cost_usd: Optional[float] = None
    created_at: Optional[datetime] = None
    metadata: dict[str, Any] = field(default_factory=dict)

    def as_dict(self) -> dict[str, Any]:
        return {
            "decision_id": self.decision_id,
            "capability_id": self.capability_id.value,
            "tenant_id": self.tenant_id,
            "model": self.model,
            "prompt_version": self.prompt_version,
            "confidence": self.confidence,
            "citations": [
                {
                    "source_id": c.source_id,
                    "source_kind": c.source_kind,
                    "excerpt": c.excerpt,
                    "record_path": c.record_path,
                    "tenant_id": c.tenant_id,
                }
                for c in self.citations
            ],
            "human_decision": self.human_decision.value,
            "latency_ms": self.latency_ms,
            "cost_usd": self.cost_usd,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "metadata": dict(self.metadata),
        }


@dataclass(frozen=True)
class ConfidenceResult:
    score: float
    band: ConfidenceBand
    disposition: OutputDisposition
    reasons: tuple[str, ...] = ()

    def as_dict(self) -> dict[str, Any]:
        return {
            "score": self.score,
            "band": self.band.value,
            "disposition": self.disposition.value,
            "reasons": list(self.reasons),
        }


def coerce_uuid(value: UUID | str | None) -> Optional[str]:
    if value is None:
        return None
    return str(value)


# Re-export for convenience at package boundary consumers.
__all__ = [
    "ApprovalRecord",
    "AgentDecisionLog",
    "CapabilityId",
    "CausalityMode",
    "ConfidenceBand",
    "ConfidenceResult",
    "GroundedNumber",
    "HumanDecision",
    "OutputDisposition",
    "RiskTier",
    "SourceCitation",
    "WhyExplanation",
    "coerce_uuid",
]

"""Structured logging and metrics for every agent decision (Part 6).

Same lineage as Alerts History — engineering gets more granularity, not a
separate disconnected log.
"""

from __future__ import annotations

import logging
from collections import defaultdict
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Any, Optional
from uuid import uuid4

from app.ai_harness.inventory import CapabilityId
from app.ai_harness.types import (
    AgentDecisionLog,
    HumanDecision,
    SourceCitation,
)

logger = logging.getLogger("salesnest.ai_harness.decisions")


@dataclass
class CapabilityMetrics:
    capability_id: str
    decisions: int = 0
    approved: int = 0
    declined: int = 0
    dismissed: int = 0
    no_action: int = 0
    confidence_sum: float = 0.0
    latency_sum_ms: float = 0.0
    cost_sum_usd: float = 0.0
    human_review_disagreements: int = 0
    human_reviews: int = 0

    @property
    def approval_rate(self) -> Optional[float]:
        decided = self.approved + self.declined
        if decided == 0:
            return None
        return self.approved / decided

    @property
    def decline_rate(self) -> Optional[float]:
        decided = self.approved + self.declined
        if decided == 0:
            return None
        return self.declined / decided

    @property
    def avg_confidence(self) -> Optional[float]:
        if self.decisions == 0:
            return None
        return self.confidence_sum / self.decisions

    def as_dict(self) -> dict[str, Any]:
        return {
            "capability_id": self.capability_id,
            "decisions": self.decisions,
            "approved": self.approved,
            "declined": self.declined,
            "dismissed": self.dismissed,
            "no_action": self.no_action,
            "approval_rate": self.approval_rate,
            "decline_rate": self.decline_rate,
            "avg_confidence": self.avg_confidence,
            "avg_latency_ms": (self.latency_sum_ms / self.decisions) if self.decisions else None,
            "total_cost_usd": self.cost_sum_usd,
            "human_review_disagreement_rate": (
                self.human_review_disagreements / self.human_reviews
                if self.human_reviews
                else None
            ),
        }


class DecisionLogStore:
    """Append-only agent decision log that feeds Alerts History lineage."""

    def __init__(self, rows: Optional[list[dict[str, Any]]] = None) -> None:
        self._rows: list[dict[str, Any]] = list(rows or [])

    def record(
        self,
        *,
        capability_id: CapabilityId | str,
        tenant_id: str,
        model: str,
        prompt_version: str,
        confidence: float,
        citations: Optional[list[SourceCitation]] = None,
        human_decision: HumanDecision | str = HumanDecision.PENDING,
        latency_ms: Optional[int] = None,
        cost_usd: Optional[float] = None,
        metadata: Optional[dict[str, Any]] = None,
        decision_id: Optional[str] = None,
    ) -> AgentDecisionLog:
        cap = (
            capability_id
            if isinstance(capability_id, CapabilityId)
            else CapabilityId(capability_id)
        )
        hd = (
            human_decision
            if isinstance(human_decision, HumanDecision)
            else HumanDecision(human_decision)
        )
        log = AgentDecisionLog(
            decision_id=decision_id or f"ad_{uuid4().hex[:16]}",
            capability_id=cap,
            tenant_id=str(tenant_id),
            model=model,
            prompt_version=prompt_version,
            confidence=float(confidence),
            citations=list(citations or []),
            human_decision=hd,
            latency_ms=latency_ms,
            cost_usd=cost_usd,
            created_at=datetime.now(timezone.utc),
            metadata=dict(metadata or {}),
        )
        row = log.as_dict()
        self._rows.append(row)
        logger.info(
            "agent_decision",
            extra={
                "capability_id": log.capability_id.value,
                "tenant_id": log.tenant_id,
                "confidence": log.confidence,
                "prompt_version": log.prompt_version,
                "human_decision": log.human_decision.value,
            },
        )
        return log

    def attach_human_decision(
        self,
        decision_id: str,
        human_decision: HumanDecision | str,
    ) -> None:
        hd = (
            human_decision
            if isinstance(human_decision, HumanDecision)
            else HumanDecision(human_decision)
        )
        for row in self._rows:
            if row.get("decision_id") == decision_id:
                row["human_decision"] = hd.value
                return
        raise KeyError(f"decision not found: {decision_id}")

    def metrics_by_capability(self) -> dict[str, CapabilityMetrics]:
        buckets: dict[str, CapabilityMetrics] = {}
        for row in self._rows:
            cid = row["capability_id"]
            m = buckets.get(cid) or CapabilityMetrics(capability_id=cid)
            m.decisions += 1
            m.confidence_sum += float(row.get("confidence") or 0)
            if row.get("latency_ms") is not None:
                m.latency_sum_ms += float(row["latency_ms"])
            if row.get("cost_usd") is not None:
                m.cost_sum_usd += float(row["cost_usd"])
            hd = row.get("human_decision")
            if hd == HumanDecision.APPROVED.value:
                m.approved += 1
            elif hd == HumanDecision.DECLINED.value:
                m.declined += 1
            elif hd == HumanDecision.DISMISSED.value:
                m.dismissed += 1
            elif hd == HumanDecision.NO_ACTION.value:
                m.no_action += 1
            buckets[cid] = m
        return buckets

    def export(self) -> list[dict[str, Any]]:
        return list(self._rows)

    def as_alerts_history_lineage(self, decision_id: str) -> Optional[dict[str, Any]]:
        """Subset suitable for joining onto Alerts History records."""
        for row in self._rows:
            if row.get("decision_id") == decision_id:
                return {
                    "agent_decision_id": row["decision_id"],
                    "capability_id": row["capability_id"],
                    "model": row["model"],
                    "prompt_version": row["prompt_version"],
                    "confidence": row["confidence"],
                    "citations": row.get("citations") or [],
                    "human_decision": row.get("human_decision"),
                }
        return None


# --- Incident response -------------------------------------------------------

INCIDENT_PLAYBOOK = {
    "hallucination": {
        "severity": "high",
        "page": "ai-oncall",
        "steps": [
            "Identify capability_id + prompt_version from decision log",
            "Suppress further outputs for that prompt_version (shadow or kill switch)",
            "Rollback applied content via ApprovalGate.rollback(snapshot_id)",
            "Notify affected tenants with plain-language summary",
            "Add failing case to golden dataset before re-enable",
        ],
    },
    "cross_tenant_leak": {
        "severity": "critical",
        "page": "security-oncall",
        "steps": [
            "Disable PeerAggregateService queries immediately",
            "Audit decision logs for multi-tenant raw context",
            "Notify security + affected tenants",
            "Preserve logs; do not delete evidence",
        ],
    },
    "scoring_bias": {
        "severity": "high",
        "page": "ai-oncall",
        "steps": [
            "Freeze roleplay scoring model/prompt promotion",
            "Run fairness golden suite",
            "Re-score affected sessions offline; do not silently alter live grades",
            "Notify owners of impacted dealerships",
        ],
    },
}


def playbook_for(incident_type: str) -> dict[str, Any]:
    if incident_type not in INCIDENT_PLAYBOOK:
        raise KeyError(f"unknown incident type: {incident_type}")
    return dict(INCIDENT_PLAYBOOK[incident_type])

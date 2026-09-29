"""Part 1 — every AI-touched surface in SalesNest.

Nothing gets guardrailed if it isn't on this list. Capability IDs are stable
and appear on every agent decision log (observability.decisions).
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import Enum


class RiskTier(str, Enum):
    HIGH = "high"
    MEDIUM_HIGH = "medium_high"
    MEDIUM = "medium"
    LOW = "low"


class CapabilityId(str, Enum):
    VOICE_ROLEPLAY = "voice_roleplay"
    ROLEPLAY_SCORING = "roleplay_scoring"
    DNA_CONTENT_GENERATION = "dna_content_generation"
    DNA_FRESHNESS = "dna_freshness"
    DNA_UPDATE_DRAFTING = "dna_update_drafting"
    MODULE_PERFORMANCE_FLAG = "module_performance_flag"
    OBJECTION_TREND = "objection_trend"
    WEEKLY_DIGEST = "weekly_digest"
    COACHING_SUGGESTION = "coaching_suggestion"
    TURNOVER_RISK = "turnover_risk"
    REVENUE_AT_RISK = "revenue_at_risk"
    WHAT_IF_SIMULATOR = "what_if_simulator"
    BEST_PRACTICE_PLAYBOOK = "best_practice_playbook"
    PEER_BENCHMARK = "peer_benchmark"


@dataclass(frozen=True)
class AiCapability:
    id: CapabilityId
    label: str
    surfaces: str
    risk: RiskTier
    requires_human_approval_for_writes: bool
    is_generative: bool
    notes: str = ""


# Canonical inventory — keep in sync with the AI Engineering Guardrails spec Part 1.
AI_CAPABILITIES: tuple[AiCapability, ...] = (
    AiCapability(
        CapabilityId.VOICE_ROLEPLAY,
        "Voice roleplay — AI buyer persona",
        "Rep practice sessions",
        RiskTier.HIGH,
        False,  # conversation itself; scoring/writes are separate
        True,
        "Real-time, unscripted, rep-facing",
    ),
    AiCapability(
        CapabilityId.ROLEPLAY_SCORING,
        "Roleplay competence scoring",
        "Readiness scores, People & Readiness, Objection Bank",
        RiskTier.HIGH,
        False,  # scores inform; content writes still gated elsewhere
        True,
        "Affects rep evaluation; fairness eval required",
    ),
    AiCapability(
        CapabilityId.DNA_CONTENT_GENERATION,
        "Company Information content generation",
        "Training & DNA → DNA Manager",
        RiskTier.HIGH,
        True,
        True,
    ),
    AiCapability(
        CapabilityId.DNA_FRESHNESS,
        "DNA freshness / staleness detection",
        "Training & DNA, DNA Freshness by Store",
        RiskTier.MEDIUM,
        False,  # flags only
        False,
    ),
    AiCapability(
        CapabilityId.DNA_UPDATE_DRAFTING,
        "Agentic DNA update drafting",
        "Agent Briefing → Action Items & Approvals",
        RiskTier.HIGH,
        True,
        True,
    ),
    AiCapability(
        CapabilityId.MODULE_PERFORMANCE_FLAG,
        "Module performance flagging",
        "Hatch Module Library",
        RiskTier.MEDIUM,
        False,
        False,
    ),
    AiCapability(
        CapabilityId.OBJECTION_TREND,
        "Objection frequency / trend detection",
        "Objection Bank heatmap",
        RiskTier.MEDIUM,
        False,
        False,
    ),
    AiCapability(
        CapabilityId.WEEKLY_DIGEST,
        "Weekly Digest narrative generation",
        "Agent Briefing",
        RiskTier.HIGH,
        False,  # narrative inform; write actions still gated
        True,
        "Causal language constrained",
    ),
    AiCapability(
        CapabilityId.COACHING_SUGGESTION,
        "Coaching suggestion generation",
        "Coaching & Actions, Store Report Card",
        RiskTier.MEDIUM_HIGH,
        True,
        True,
    ),
    AiCapability(
        CapabilityId.TURNOVER_RISK,
        "Turnover risk prediction",
        "People & Readiness, Portfolio Overview",
        RiskTier.HIGH,
        False,  # prediction flag; must carry why
        False,
        "Numbers from deterministic engine only",
    ),
    AiCapability(
        CapabilityId.REVENUE_AT_RISK,
        "Revenue-at-risk calculation",
        "Revenue & Financials, Portfolio Overview",
        RiskTier.HIGH,
        False,
        False,
        "Numbers from deterministic engine only",
    ),
    AiCapability(
        CapabilityId.WHAT_IF_SIMULATOR,
        "What-If Simulator projections",
        "Coaching & Actions",
        RiskTier.MEDIUM,
        False,
        False,
        "Clearly hypothetical",
    ),
    AiCapability(
        CapabilityId.BEST_PRACTICE_PLAYBOOK,
        "Best-practice playbook auto-surfacing",
        "Benchmarking",
        RiskTier.MEDIUM,
        True,
        True,
    ),
    AiCapability(
        CapabilityId.PEER_BENCHMARK,
        "Peer benchmark aggregation",
        "Benchmarking",
        RiskTier.HIGH,
        False,
        False,
        "Cross-tenant: anonymized aggregates only",
    ),
)

_BY_ID = {c.id: c for c in AI_CAPABILITIES}


def get_capability(capability_id: CapabilityId | str) -> AiCapability:
    key = CapabilityId(capability_id) if isinstance(capability_id, str) else capability_id
    return _BY_ID[key]


def high_risk_capabilities() -> tuple[AiCapability, ...]:
    return tuple(c for c in AI_CAPABILITIES if c.risk == RiskTier.HIGH)


def write_gated_capabilities() -> tuple[AiCapability, ...]:
    return tuple(c for c in AI_CAPABILITIES if c.requires_human_approval_for_writes)

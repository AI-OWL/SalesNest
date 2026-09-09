"""SalesNest AI engineering harness — shared guardrails every AI surface passes through.

Core principle: **Agent Proposes, Human Disposes.**

Composes with ``app.llm_guardrails`` (pre-delivery shape/fact-judge for Hatch content).
This package owns product-level approval gates, grounding, tenancy, confidence,
eval/shadow/canary, observability, and human-review sampling.

See ``README.md`` in this package for integration points.
"""

from app.ai_harness.approval import (
    NEVER_BULK_APPROVABLE,
    ApprovalGate,
    ApprovalGateError,
    SnapshotStore,
    WriteActionType,
    resolve_bulk_policy,
)
from app.ai_harness.confidence import apply_confidence_to_item, score_suggestion_confidence
from app.ai_harness.eval import (
    CanaryCohort,
    CanaryRouter,
    EvalSuite,
    ShadowModeStore,
    load_golden_suite,
    regression_gate,
    run_suite,
)
from app.ai_harness.grounding import (
    BeforeAfterChange,
    CausalityViolation,
    GroundingDocument,
    GroundingError,
    NumericGroundingError,
    TriggerEvent,
    attach_citations_to_paragraphs,
    enforce_causality_framing,
    grounded_number,
    narrate_with_numbers,
    permit_causal_language,
    require_grounding,
    retrieve_grounding,
    validate_narrative_numbers,
)
from app.ai_harness.inventory import (
    AI_CAPABILITIES,
    CapabilityId,
    RiskTier,
    get_capability,
    high_risk_capabilities,
)
from app.ai_harness.observability import DecisionLogStore, playbook_for
from app.ai_harness.output import (
    SanityBoundsError,
    WhyContractError,
    build_why,
    check_percentage_lift,
    check_revenue_at_risk,
    require_why_fields,
    scrub_pii,
)
from app.ai_harness.sampling import HumanReviewSampler
from app.ai_harness.tenancy import (
    AnonymizedStat,
    PeerAggregateService,
    TenancyIsolationError,
    TenantScope,
    assert_single_tenant_context,
)
from app.ai_harness.types import (
    ApprovalRecord,
    CausalityMode,
    ConfidenceResult,
    GroundedNumber,
    HumanDecision,
    SourceCitation,
    WhyExplanation,
)
from app.ai_harness.voice import (
    DIFFICULTY_ENVELOPE,
    OBJECTION_HANDLING_RUBRIC,
    GradingPacket,
    sanitize_source_upload,
    scan_output_toxicity,
    scan_rep_input_for_injection,
)

__all__ = [
    "AI_CAPABILITIES",
    "ApprovalGate",
    "ApprovalGateError",
    "ApprovalRecord",
    "AnonymizedStat",
    "BeforeAfterChange",
    "CanaryCohort",
    "CanaryRouter",
    "CapabilityId",
    "CausalityMode",
    "CausalityViolation",
    "ConfidenceResult",
    "DIFFICULTY_ENVELOPE",
    "DecisionLogStore",
    "EvalSuite",
    "GradingPacket",
    "GroundedNumber",
    "GroundingDocument",
    "GroundingError",
    "HumanDecision",
    "HumanReviewSampler",
    "NEVER_BULK_APPROVABLE",
    "NumericGroundingError",
    "OBJECTION_HANDLING_RUBRIC",
    "PeerAggregateService",
    "RiskTier",
    "SanityBoundsError",
    "ShadowModeStore",
    "SnapshotStore",
    "SourceCitation",
    "TenantScope",
    "TenancyIsolationError",
    "TriggerEvent",
    "WhyContractError",
    "WhyExplanation",
    "WriteActionType",
    "apply_confidence_to_item",
    "assert_single_tenant_context",
    "attach_citations_to_paragraphs",
    "build_why",
    "check_percentage_lift",
    "check_revenue_at_risk",
    "enforce_causality_framing",
    "get_capability",
    "grounded_number",
    "high_risk_capabilities",
    "load_golden_suite",
    "narrate_with_numbers",
    "permit_causal_language",
    "playbook_for",
    "regression_gate",
    "require_grounding",
    "require_why_fields",
    "resolve_bulk_policy",
    "retrieve_grounding",
    "run_suite",
    "sanitize_source_upload",
    "scan_output_toxicity",
    "scan_rep_input_for_injection",
    "score_suggestion_confidence",
    "scrub_pii",
    "validate_narrative_numbers",
]

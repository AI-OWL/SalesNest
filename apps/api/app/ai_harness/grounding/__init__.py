"""Grounding layer: retrieval, citations, numeric separation, causality."""

from app.ai_harness.grounding.causality import (
    BeforeAfterChange,
    CausalityViolation,
    TriggerEvent,
    enforce_causality_framing,
    permit_causal_language,
    resolve_causality_mode,
)
from app.ai_harness.grounding.numeric import (
    NumericGroundingError,
    grounded_number,
    narrate_with_numbers,
    validate_narrative_numbers,
)
from app.ai_harness.grounding.retrieval import (
    GroundingDocument,
    GroundingError,
    RetrievalResult,
    attach_citations_to_paragraphs,
    citation_supports_claim,
    require_grounding,
    retrieve_grounding,
)

__all__ = [
    "BeforeAfterChange",
    "CausalityViolation",
    "GroundingDocument",
    "GroundingError",
    "NumericGroundingError",
    "RetrievalResult",
    "TriggerEvent",
    "attach_citations_to_paragraphs",
    "citation_supports_claim",
    "enforce_causality_framing",
    "grounded_number",
    "narrate_with_numbers",
    "permit_causal_language",
    "require_grounding",
    "resolve_causality_mode",
    "retrieve_grounding",
    "validate_narrative_numbers",
]
